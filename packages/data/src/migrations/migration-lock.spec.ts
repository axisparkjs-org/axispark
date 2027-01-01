import { setTimeout as sleep } from 'node:timers/promises';
import { MigrationLockTimeoutError } from '../errors/migration-lock-timeout-error';
import { MigrationLock } from './migration-lock';

jest.mock('node:timers/promises', () => ({ setTimeout: jest.fn().mockResolvedValue(undefined) }));

describe('MigrationLock', () => {
    const logger = { warn: jest.fn().mockResolvedValue(undefined) };
    let lock: MigrationLock;

    const sqlDataSource = (type: string, results: unknown[][]) => {
        const queryRunner = {
            connect: jest.fn().mockResolvedValue(undefined),
            release: jest.fn().mockResolvedValue(undefined),
            query: jest.fn(async () => results.shift() ?? [])
        };
        return { queryRunner, dataSource: { options: { type }, createQueryRunner: jest.fn(() => queryRunner) } as any };
    };

    beforeEach(() => {
        jest.clearAllMocks();
        lock = new MigrationLock(logger as any);
    });

    it('runs the callback without a lock when it is disabled', async () => {
        const { dataSource } = sqlDataSource('postgres', []);

        await expect(lock.run('PRIMARY', dataSource, { enabled: false }, async () => 'done')).resolves.toBe('done');
        expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
    });

    it.each(['postgres', 'cockroachdb', 'aurora-postgres'])('uses a Postgres advisory lock on its own connection (%s)', async (type) => {
        const { dataSource, queryRunner } = sqlDataSource(type, [[{ locked: false }], [{ locked: 't' }], []]);
        const callback = jest.fn(async () => {
            expect(queryRunner.release).not.toHaveBeenCalled();
            return 'done';
        });

        await expect(lock.run('PRIMARY', dataSource, {}, callback)).resolves.toBe('done');

        expect(dataSource.createQueryRunner).toHaveBeenCalledWith('master');
        expect(queryRunner.connect).toHaveBeenCalled();
        expect(queryRunner.query).toHaveBeenNthCalledWith(1, expect.stringMatching(/^SELECT pg_try_advisory_lock\(\d+\) AS "locked"$/));
        expect(queryRunner.query).toHaveBeenNthCalledWith(3, expect.stringMatching(/^SELECT pg_advisory_unlock\(\d+\)$/));
        expect(sleep).toHaveBeenCalledWith(MigrationLock.POLL_INTERVAL);
        expect(queryRunner.release).toHaveBeenCalledTimes(1);
    });

    it('fails with MigrationLockTimeoutError and releases the connection when the lock is not acquired in time', async () => {
        const { dataSource, queryRunner } = sqlDataSource('postgres', [[{ locked: false }]]);
        const callback = jest.fn();

        await expect(lock.run('PRIMARY', dataSource, { timeout: 0 }, callback)).rejects.toBeInstanceOf(MigrationLockTimeoutError);
        expect(callback).not.toHaveBeenCalled();
        expect(queryRunner.release).toHaveBeenCalledTimes(1);
    });

    it('releases the lock and the connection when the callback fails', async () => {
        const { dataSource, queryRunner } = sqlDataSource('postgres', [[{ locked: true }], []]);
        const failure = new Error('migration failed');

        await expect(
            lock.run('PRIMARY', dataSource, {}, async () => {
                throw failure;
            })
        ).rejects.toBe(failure);
        expect(queryRunner.query).toHaveBeenLastCalledWith(expect.stringContaining('pg_advisory_unlock'));
        expect(queryRunner.release).toHaveBeenCalledTimes(1);
    });

    it('releases the connection when acquiring the lock fails', async () => {
        const { dataSource, queryRunner } = sqlDataSource('postgres', []);
        const failure = new Error('connection lost');
        queryRunner.query.mockRejectedValue(failure);

        await expect(lock.run('PRIMARY', dataSource, {}, jest.fn())).rejects.toBe(failure);
        expect(queryRunner.release).toHaveBeenCalledTimes(1);
    });

    it.each(['mysql', 'mariadb', 'aurora-mysql'])('uses GET_LOCK with the timeout in seconds (%s)', async (type) => {
        const { dataSource, queryRunner } = sqlDataSource(type, [[{ locked: '1' }], []]);

        await lock.run('PRIMARY', dataSource, { timeout: 1500 }, async () => undefined);

        expect(queryRunner.query).toHaveBeenNthCalledWith(1, "SELECT GET_LOCK('axispark_migrations', 2) AS locked");
        expect(queryRunner.query).toHaveBeenNthCalledWith(2, "SELECT RELEASE_LOCK('axispark_migrations')");
    });

    it('fails when GET_LOCK times out', async () => {
        const { dataSource } = sqlDataSource('mysql', [[{ locked: 0 }]]);

        await expect(lock.run('PRIMARY', dataSource, {}, jest.fn())).rejects.toThrow(
            "The migrations lock of data source 'PRIMARY' was not acquired in 60000 ms"
        );
    });

    it('uses sp_getapplock in SQL Server', async () => {
        const { dataSource, queryRunner } = sqlDataSource('mssql', [[{ result: 0 }], []]);

        await lock.run('PRIMARY', dataSource, { timeout: 2000 }, async () => undefined);

        expect(queryRunner.query).toHaveBeenNthCalledWith(1, expect.stringContaining("sp_getapplock @Resource = 'axispark_migrations'"));
        expect(queryRunner.query).toHaveBeenNthCalledWith(1, expect.stringContaining('@LockTimeout = 2000'));
        expect(queryRunner.query).toHaveBeenNthCalledWith(2, "EXEC sp_releaseapplock @Resource = 'axispark_migrations', @LockOwner = 'Session'");

        const timedOut = sqlDataSource('mssql', [[{ result: -1 }]]);
        await expect(lock.run('PRIMARY', timedOut.dataSource, {}, jest.fn())).rejects.toBeInstanceOf(MigrationLockTimeoutError);
    });

    it('uses DBMS_LOCK in Oracle', async () => {
        const { dataSource, queryRunner } = sqlDataSource('oracle', [[], []]);

        await lock.run('PRIMARY', dataSource, { timeout: 1000 }, async () => undefined);

        expect(queryRunner.query).toHaveBeenNthCalledWith(
            1,
            expect.stringMatching(/DBMS_LOCK\.REQUEST\(id => \d+, lockmode => DBMS_LOCK\.X_MODE, timeout => 1,/)
        );
        expect(queryRunner.query).toHaveBeenNthCalledWith(2, expect.stringMatching(/DBMS_LOCK\.RELEASE\(id => \d+\)/));
    });

    it('fails when DBMS_LOCK times out, and rethrows other Oracle errors', async () => {
        const timedOut = sqlDataSource('oracle', []);
        timedOut.queryRunner.query.mockRejectedValue(new Error('ORA-20001: Lock not acquired: 1'));
        await expect(lock.run('PRIMARY', timedOut.dataSource, {}, jest.fn())).rejects.toBeInstanceOf(MigrationLockTimeoutError);

        const failing = sqlDataSource('oracle', []);
        const failure = new Error('ORA-06550: PLS-00201');
        failing.queryRunner.query.mockRejectedValue(failure);
        await expect(lock.run('PRIMARY', failing.dataSource, {}, jest.fn())).rejects.toBe(failure);
    });

    it.each(['better-sqlite3', 'sqljs'])('does not lock SQLite (%s)', async (type) => {
        const { dataSource } = sqlDataSource(type, []);

        await expect(lock.run('PRIMARY', dataSource, {}, async () => 'done')).resolves.toBe('done');
        expect(dataSource.createQueryRunner).not.toHaveBeenCalled();
        expect(logger.warn).not.toHaveBeenCalled();
    });

    it('warns once and runs without a lock for drivers without one', async () => {
        const { dataSource } = sqlDataSource('spanner', []);

        await lock.run('PRIMARY', dataSource, {}, async () => undefined);
        await lock.run('PRIMARY', dataSource, {}, async () => undefined);

        expect(logger.warn).toHaveBeenCalledTimes(1);
        expect(logger.warn).toHaveBeenCalledWith(
            "Data source 'PRIMARY' uses the 'spanner' driver, which has no migrations lock: the migrations run without it."
        );
    });

    describe('MongoDB', () => {
        const mongoDataSource = () => {
            const collection = {
                createIndex: jest.fn().mockResolvedValue(undefined),
                insertOne: jest.fn().mockResolvedValue(undefined),
                deleteOne: jest.fn().mockResolvedValue(undefined),
                updateOne: jest.fn().mockResolvedValue(undefined)
            };
            const db = { collection: jest.fn(() => collection) };
            const client = { db: jest.fn(() => db) };
            const dataSource = { options: { type: 'mongodb', database: 'app' }, manager: { mongoQueryRunner: { databaseConnection: client } } } as any;
            return { collection, db, client, dataSource };
        };

        afterEach(() => {
            jest.useRealTimers();
        });

        it('inserts a lock document with a TTL, refreshes it and deletes it', async () => {
            jest.useFakeTimers();
            const { collection, db, client, dataSource } = mongoDataSource();
            const duplicate = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
            collection.insertOne.mockRejectedValueOnce(duplicate).mockResolvedValueOnce(undefined);

            await lock.run('PRIMARY', dataSource, { ttl: 3000 }, async () => {
                jest.advanceTimersByTime(1000);
            });

            expect(client.db).toHaveBeenCalledWith('app');
            expect(db.collection).toHaveBeenCalledWith('migrations_lock');
            expect(collection.createIndex).toHaveBeenCalledWith({ expiresAt: 1 }, { expireAfterSeconds: 0 });
            expect(collection.deleteOne).toHaveBeenCalledWith({ _id: 'axispark_migrations', expiresAt: { $lt: expect.any(Date) } });
            expect(collection.insertOne).toHaveBeenCalledTimes(2);
            const [{ owner }] = collection.insertOne.mock.calls[1] as [{ owner: string }][];
            expect(collection.insertOne).toHaveBeenLastCalledWith({ _id: 'axispark_migrations', owner, expiresAt: expect.any(Date) });
            expect(collection.updateOne).toHaveBeenCalledWith({ _id: 'axispark_migrations', owner }, { $set: { expiresAt: expect.any(Date) } });
            expect(collection.deleteOne).toHaveBeenLastCalledWith({ _id: 'axispark_migrations', owner });

            collection.updateOne.mockClear();
            jest.advanceTimersByTime(5000);
            expect(collection.updateOne).not.toHaveBeenCalled();
        });

        it('warns when the lock is not refreshed', async () => {
            jest.useFakeTimers();
            const { collection, dataSource } = mongoDataSource();
            collection.updateOne.mockRejectedValue(new Error('network error'));

            await lock.run('PRIMARY', dataSource, { ttl: 300 }, async () => {
                jest.advanceTimersByTime(100);
                await Promise.resolve();
            });

            expect(logger.warn).toHaveBeenCalledWith("The migrations lock of data source 'PRIMARY' was not refreshed: network error");
        });

        it('fails when another instance holds the lock, and rethrows other errors', async () => {
            const held = mongoDataSource();
            held.collection.insertOne.mockRejectedValue(Object.assign(new Error('duplicate'), { code: 11000 }));
            await expect(lock.run('PRIMARY', held.dataSource, { timeout: 0 }, jest.fn())).rejects.toBeInstanceOf(MigrationLockTimeoutError);

            const failing = mongoDataSource();
            const failure = new Error('not authorized');
            failing.collection.insertOne.mockRejectedValue(failure);
            await expect(lock.run('PRIMARY', failing.dataSource, {}, jest.fn())).rejects.toBe(failure);
        });
    });
});
