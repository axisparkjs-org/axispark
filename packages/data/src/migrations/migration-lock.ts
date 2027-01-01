import { Inject, Injectable } from '@axisparkjs/di';
import { Logger } from '@axisparkjs/logger';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { DataSource, MongoEntityManager, QueryRunner } from 'typeorm';
import { DATA_LOGGER } from '../di';
import { MigrationLockTimeoutError } from '../errors/migration-lock-timeout-error';
import { MigrationLockOptions } from './migrations-options';

/** The parts of a MongoDB collection that the lock uses. */
interface LockCollection {
    createIndex(keys: object, options: object): Promise<unknown>;
    insertOne(document: object): Promise<unknown>;
    deleteOne(filter: object): Promise<unknown>;
    updateOne(filter: object, update: object): Promise<unknown>;
}

/** Releases an acquired lock. */
type Release = () => Promise<void>;

/**
 * Lock that prevents two instances of the application from running the migrations of a data source at the same time.
 * It is held on its own connection while TypeORM migrates on another one, so the pool needs at least two connections.
 *
 * | Driver | Mechanism |
 * |---|---|
 * | PostgreSQL, CockroachDB | `pg_try_advisory_lock` |
 * | MySQL, MariaDB | `GET_LOCK` |
 * | SQL Server | `sp_getapplock` |
 * | Oracle | `DBMS_LOCK.REQUEST` |
 * | MongoDB | A document with a fixed `_id` in the `migrations_lock` collection, with a TTL |
 * | SQLite | No lock: the database is a single file |
 */
@Injectable()
export class MigrationLock {
    /** The name of the lock, and the `_id` of the MongoDB lock document. */
    static readonly NAME = 'axispark_migrations';
    /** The MongoDB collection of the lock. */
    static readonly MONGO_COLLECTION = 'migrations_lock';
    /** The milliseconds between two attempts to acquire a lock that is polled. */
    static readonly POLL_INTERVAL = 500;

    private readonly warnings = new Set<string>();

    constructor(@Inject(DATA_LOGGER) private readonly logger: Logger) {}

    /**
     * Runs the callback while holding the migrations lock of the data source.
     * @param name The name of the data source.
     * @param dataSource The data source.
     * @param options The lock options.
     * @param callback The code to run inside the lock.
     * @throws MigrationLockTimeoutError When the lock is not acquired in time.
     */
    async run<T>(name: string, dataSource: DataSource, options: MigrationLockOptions, callback: () => Promise<T>): Promise<T> {
        if (options.enabled === false) return callback();

        const timeout = options.timeout ?? 60_000;
        const release = await this.acquire(name, dataSource, timeout, options.ttl ?? 30_000);
        try {
            return await callback();
        } finally {
            await release();
        }
    }

    private async acquire(name: string, dataSource: DataSource, timeout: number, ttl: number): Promise<Release> {
        switch (dataSource.options.type) {
            case 'postgres':
            case 'cockroachdb':
            case 'aurora-postgres':
                return this.withQueryRunner(name, dataSource, timeout, (queryRunner) => this.acquirePostgres(queryRunner, timeout));
            case 'mysql':
            case 'mariadb':
            case 'aurora-mysql':
                return this.withQueryRunner(name, dataSource, timeout, (queryRunner) => this.acquireMySql(queryRunner, timeout));
            case 'mssql':
                return this.withQueryRunner(name, dataSource, timeout, (queryRunner) => this.acquireSqlServer(queryRunner, timeout));
            case 'oracle':
                return this.withQueryRunner(name, dataSource, timeout, (queryRunner) => this.acquireOracle(queryRunner, timeout));
            case 'mongodb':
                return this.acquireMongo(name, dataSource, timeout, ttl);
            case 'better-sqlite3':
            case 'sqljs':
            case 'capacitor':
            case 'cordova':
            case 'expo':
            case 'nativescript':
            case 'react-native':
                return async () => undefined;
            default:
                this.warnUnsupported(name, dataSource.options.type);
                return async () => undefined;
        }
    }

    /** Acquires the lock on a dedicated connection, and releases the connection with the lock, or when it is not acquired. */
    private async withQueryRunner(
        name: string,
        dataSource: DataSource,
        timeout: number,
        acquire: (queryRunner: QueryRunner) => Promise<Release | undefined>
    ): Promise<Release> {
        const queryRunner = dataSource.createQueryRunner('master');
        let release: Release | undefined;
        try {
            await queryRunner.connect();
            release = await acquire(queryRunner);
        } finally {
            if (!release) await queryRunner.release();
        }
        if (!release) throw new MigrationLockTimeoutError(name, timeout);

        const unlock = release;
        return async () => {
            try {
                await unlock();
            } finally {
                await queryRunner.release();
            }
        };
    }

    private async acquirePostgres(queryRunner: QueryRunner, timeout: number): Promise<Release | undefined> {
        const key = this.hash(MigrationLock.NAME);
        const acquired = await this.poll(timeout, async () => {
            const [row] = await queryRunner.query(`SELECT pg_try_advisory_lock(${key}) AS "locked"`);
            return row?.locked === true || row?.locked === 't';
        });
        if (!acquired) return undefined;
        return async () => {
            await queryRunner.query(`SELECT pg_advisory_unlock(${key})`);
        };
    }

    private async acquireMySql(queryRunner: QueryRunner, timeout: number): Promise<Release | undefined> {
        const [row] = await queryRunner.query(`SELECT GET_LOCK('${MigrationLock.NAME}', ${this.seconds(timeout)}) AS locked`);
        if (Number(row?.locked) !== 1) return undefined;
        return async () => {
            await queryRunner.query(`SELECT RELEASE_LOCK('${MigrationLock.NAME}')`);
        };
    }

    private async acquireSqlServer(queryRunner: QueryRunner, timeout: number): Promise<Release | undefined> {
        const [row] = await queryRunner.query(
            `DECLARE @result int; EXEC @result = sp_getapplock @Resource = '${MigrationLock.NAME}', @LockMode = 'Exclusive', @LockOwner = 'Session', @LockTimeout = ${Math.max(0, Math.floor(timeout))}; SELECT @result AS result`
        );
        if (Number(row?.result) < 0) return undefined;
        return async () => {
            await queryRunner.query(`EXEC sp_releaseapplock @Resource = '${MigrationLock.NAME}', @LockOwner = 'Session'`);
        };
    }

    private async acquireOracle(queryRunner: QueryRunner, timeout: number): Promise<Release | undefined> {
        const key = this.hash(MigrationLock.NAME);
        try {
            // 0: acquired, 4: already held by this session. DBMS_LOCK.REQUEST returns 1 on timeout.
            await queryRunner.query(
                `DECLARE result INTEGER; BEGIN result := DBMS_LOCK.REQUEST(id => ${key}, lockmode => DBMS_LOCK.X_MODE, timeout => ${this.seconds(timeout)}, release_on_commit => FALSE); IF result NOT IN (0, 4) THEN RAISE_APPLICATION_ERROR(-20001, 'Lock not acquired: ' || result); END IF; END;`
            );
        } catch (error) {
            if (String((error as Error).message).includes('ORA-20001')) return undefined;
            throw error;
        }
        return async () => {
            await queryRunner.query(`DECLARE result INTEGER; BEGIN result := DBMS_LOCK.RELEASE(id => ${key}); END;`);
        };
    }

    private async acquireMongo(name: string, dataSource: DataSource, timeout: number, ttl: number): Promise<Release> {
        const manager = dataSource.manager as MongoEntityManager;
        const database = (dataSource.options as { database?: string }).database;
        const collection = manager.mongoQueryRunner.databaseConnection.db(database).collection(MigrationLock.MONGO_COLLECTION) as unknown as LockCollection;
        const owner = randomUUID();
        const expiresAt = () => new Date(Date.now() + ttl);

        await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
        const acquired = await this.poll(timeout, async () => {
            // The TTL monitor of MongoDB runs once a minute, so an expired lock is removed here too.
            await collection.deleteOne({ _id: MigrationLock.NAME, expiresAt: { $lt: new Date() } });
            try {
                await collection.insertOne({ _id: MigrationLock.NAME, owner, expiresAt: expiresAt() });
                return true;
            } catch (error) {
                if ((error as { code?: number }).code === 11000) return false;
                throw error;
            }
        });
        if (!acquired) throw new MigrationLockTimeoutError(name, timeout);

        const heartbeat = setInterval(
            () => {
                collection.updateOne({ _id: MigrationLock.NAME, owner }, { $set: { expiresAt: expiresAt() } }).catch((error: Error) => {
                    void this.logger.warn(`The migrations lock of data source '${name}' was not refreshed: ${error.message}`);
                });
            },
            Math.max(1, Math.floor(ttl / 3))
        );
        heartbeat.unref();

        return async () => {
            clearInterval(heartbeat);
            await collection.deleteOne({ _id: MigrationLock.NAME, owner });
        };
    }

    /** Calls `attempt` until it returns `true` or the timeout elapses. */
    private async poll(timeout: number, attempt: () => Promise<boolean>): Promise<boolean> {
        const deadline = Date.now() + timeout;
        while (!(await attempt())) {
            const remaining = deadline - Date.now();
            if (remaining <= 0) return false;
            await sleep(Math.min(MigrationLock.POLL_INTERVAL, remaining));
        }
        return true;
    }

    /** Returns the timeout in whole seconds, as `GET_LOCK` and `DBMS_LOCK.REQUEST` expect. */
    private seconds(timeout: number): number {
        return Math.max(0, Math.ceil(timeout / 1000));
    }

    /** Returns a stable positive 31-bit hash of the text (FNV-1a), used as the numeric id of the lock. */
    private hash(text: string): number {
        let hash = 0x811c9dc5;
        for (let index = 0; index < text.length; index++) {
            hash ^= text.charCodeAt(index);
            hash = Math.imul(hash, 0x01000193);
        }
        return (hash >>> 0) & 0x7fffffff;
    }

    private warnUnsupported(name: string, type: string): void {
        if (this.warnings.has(name)) return;
        this.warnings.add(name);
        void this.logger.warn(`Data source '${name}' uses the '${type}' driver, which has no migrations lock: the migrations run without it.`);
    }
}
