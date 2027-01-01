import { Inject, Injectable } from '@axisparkjs/di';
import { DataSource, MigrationExecutor, MigrationInterface } from 'typeorm';
import { DataSourceConnectionManager } from '../connections';
import { DataSourceSelector } from '../connections/data-source-selector';
import { DATA_OPTIONS } from '../di';
import type { DataPluginOptions } from '../plugin/data-plugin-options';
import { MigrationDefinition } from './migration-definition';
import { MigrationLock } from './migration-lock';
import { MigrationStatus } from './migration-status';
import { MigrationsTransactionMode } from './migrations-options';

/**
 * Runs, reverts and lists the migrations of the configured data sources, with the `MigrationExecutor` of TypeORM and inside the
 * {@link MigrationLock}. It handles the migrations decorated with `@Migration` and the ones in the `migrations` option of each
 * data source. The executed migrations are recorded in the `migrations` table of TypeORM, so its CLI sees the same ones.
 *
 * @example
 * ```ts
 * const runner = await app.get(MigrationRunner);
 * const executed = await runner.run();
 * ```
 */
@Injectable()
export class MigrationRunner {
    constructor(
        private readonly dataSourceConnectionManager: DataSourceConnectionManager,
        private readonly migrationLock: MigrationLock,
        @Inject(DATA_OPTIONS) private readonly options: DataPluginOptions
    ) {}

    /**
     * Adds the decorated migrations to the migrations of their data sources. The `DataPlugin` calls it when it is registered.
     * @param definitions The migration definitions built by the `MigrationGenerator`.
     */
    register(definitions: MigrationDefinition[]): void {
        for (const definition of definitions) {
            const dataSource = this.dataSourceConnectionManager.getConnection(definition.dataSourceName);
            if (!dataSource) throw new Error(`Data source '${definition.dataSourceName}' not found.`);
            if (!dataSource.migrations.includes(definition.instance)) (dataSource.migrations as MigrationInterface[]).push(definition.instance);
        }
    }

    /**
     * Runs the pending migrations, in timestamp order.
     * @param dataSource The name of the data source. Without it, the migrations of every data source that has migrations run.
     * @returns The executed migrations.
     */
    async run(dataSource?: string): Promise<MigrationStatus[]> {
        const executed: MigrationStatus[] = [];
        for (const [name, source] of this.select(dataSource)) {
            const migrations = await this.migrationLock.run(name, source, this.options.migrations?.lock ?? {}, () =>
                source.runMigrations({ transaction: this.transactionMode(source) })
            );
            executed.push(...migrations.map((migration) => ({ dataSource: name, name: migration.name, timestamp: migration.timestamp, executed: true })));
        }
        return executed;
    }

    /**
     * Reverts the last executed migrations of a data source, one by one, the newest first.
     * @param dataSource The name of the data source, optional when there is a single one.
     * @param steps How many migrations to revert. Defaults to `1`.
     * @returns The reverted migrations.
     * @throws IrreversibleMigrationError When a decorated migration to revert does not implement `down`.
     */
    async revert(dataSource?: string, steps = 1): Promise<MigrationStatus[]> {
        const [name, source] = new DataSourceSelector(this.dataSourceConnectionManager.getAllConnections(), 'migration').select(dataSource);
        return this.migrationLock.run(name, source, this.options.migrations?.lock ?? {}, async () => {
            const reverted: MigrationStatus[] = [];
            for (let step = 0; step < steps; step++) {
                const [last] = await new MigrationExecutor(source).getExecutedMigrations();
                if (!last) break;

                // undoLastMigration ignores the transaction option of the migration, so it is applied here.
                const instance = source.migrations.find((migration) => this.nameOf(migration) === last.name);
                const inTransaction = instance?.transaction ?? this.transactionMode(source) !== 'none';
                await source.undoLastMigration({ transaction: inTransaction ? 'all' : 'none' });
                reverted.push({ dataSource: name, name: last.name, timestamp: Number(last.timestamp), executed: false });
            }
            return reverted;
        });
    }

    /**
     * Lists the migrations and whether they have been executed, in timestamp order. It includes the executed migrations
     * that are no longer in the code.
     * @param dataSource The name of the data source. Without it, every data source that has migrations is listed.
     */
    async status(dataSource?: string): Promise<MigrationStatus[]> {
        const statuses: MigrationStatus[] = [];
        for (const [name, source] of this.select(dataSource)) {
            const executed = new Map((await new MigrationExecutor(source).getExecutedMigrations()).map((migration) => [migration.name, migration]));
            const listed: MigrationStatus[] = source.migrations.map((migration) => {
                const migrationName = this.nameOf(migration);
                const status = { dataSource: name, name: migrationName, timestamp: this.timestampOf(migrationName), executed: executed.has(migrationName) };
                executed.delete(migrationName);
                return status;
            });
            for (const migration of executed.values()) {
                listed.push({ dataSource: name, name: migration.name, timestamp: Number(migration.timestamp), executed: true });
            }
            statuses.push(...listed.sort((a, b) => a.timestamp - b.timestamp));
        }
        return statuses;
    }

    /**
     * Lists the migrations that have not been executed.
     * @param dataSource The name of the data source. Without it, every data source that has migrations is checked.
     */
    async pending(dataSource?: string): Promise<MigrationStatus[]> {
        return (await this.status(dataSource)).filter((migration) => !migration.executed);
    }

    private select(dataSource?: string): [string, DataSource][] {
        if (dataSource !== undefined) return [new DataSourceSelector(this.dataSourceConnectionManager.getAllConnections(), 'migration').select(dataSource)];
        return [...this.dataSourceConnectionManager.getAllConnections().entries()].filter(([, source]) => source.migrations.length > 0);
    }

    private transactionMode(dataSource: DataSource): MigrationsTransactionMode {
        return this.options.migrations?.transaction ?? dataSource.options.migrationsTransactionMode ?? 'each';
    }

    /** Returns the name TypeORM uses for a migration instance. */
    private nameOf(migration: MigrationInterface): string {
        return migration.name ?? migration.constructor.name;
    }

    /** Returns the timestamp TypeORM reads from a migration name: its last 13 characters. */
    private timestampOf(name: string): number {
        return Number.parseInt(name.slice(-13), 10);
    }
}
