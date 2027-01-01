import { AxiSparkContext, HealthEngine, Plugin } from '@axisparkjs/core';
import { Logger } from '@axisparkjs/logger';
import { DataPluginOptions } from './data-plugin-options';
import { DATA_LOGGER, DATA_OPTIONS, dataRepositoryToken, dataSourceToken } from '../di';
import { PluginNotConfiguredError } from '@axisparkjs/core';
import { Injectable, Injector } from '@axisparkjs/di';
import { DataSourceConnectionManager } from '../connections';
import { RepositoryGenerator } from '../repository/repository-generator';
import { DataSourceHealthIndicator } from '../health';
import { TransactionManager } from '../transactions/transaction-manager';
import { MigrationGenerator } from '../migrations/migration-generator';
import { MigrationRunner } from '../migrations/migration-runner';
import { MIGRATIONS_ON_START_ENV, MigrationsOnStart } from '../migrations/migrations-options';
import { PendingMigrationsError } from '../errors/pending-migrations-error';

/**
 * A plugin for integrating Data persistence into the application.
 */
@Injectable()
export class DataPlugin extends Plugin {
    private context: AxiSparkContext;
    declare protected options: DataPluginOptions;
    private dataSourceConnectionManager: DataSourceConnectionManager;
    private repositoryGenerator: RepositoryGenerator;
    private transactionManager: TransactionManager;

    constructor(
        private logger: Logger,
        private readonly injector: Injector
    ) {
        super();
    }

    /**
     * Initializes data sources and registers each decorated repository with the application container.
     *
     * @param context Application context whose container receives the data sources and repositories.
     * @param options Data plugin configuration with one or more named TypeORM sources.
     */
    async onRegister(context: AxiSparkContext, options?: DataPluginOptions): Promise<void> {
        if (!options) throw new PluginNotConfiguredError(DataPlugin.name);
        this.context = context;
        this.options = options;
        this.logger = this.logger.child('DataPlugin');

        this.registerContainerBindings();
        await this.registerDataSourcesAndRepositories();
        await this.registerTransactionManager();
        await this.registerMigrations();
        await this.registerHealthChecks();

        await this.logger.info(`Plugin registered`);
    }

    private registerContainerBindings(): void {
        this.context.container.bind({ token: DATA_OPTIONS, useValue: this.options });
        this.context.container.bind({ token: DATA_LOGGER, useValue: this.logger });
    }

    private async registerDataSourcesAndRepositories(): Promise<void> {
        this.dataSourceConnectionManager = await this.injector.get(DataSourceConnectionManager);
        await this.dataSourceConnectionManager.createConnections();
        const dataSources = this.dataSourceConnectionManager.getAllConnections();
        for (const [name, dataSource] of dataSources.entries()) {
            this.context.container.bind({
                token: dataSourceToken(name),
                useValue: dataSource
            });
        }

        this.repositoryGenerator = await this.injector.get(RepositoryGenerator);
        const repositoryDefinitions = await this.repositoryGenerator.generate();
        for (const repoDef of repositoryDefinitions) {
            this.context.container.bind({
                token: repoDef.target,
                useValue: repoDef.implementation
            });
            this.context.container.bind({
                token: dataRepositoryToken(repoDef.target),
                useValue: repoDef.implementation
            });
        }
        await this.logger.info(`Repositories registered: ${repositoryDefinitions.map((r) => r.target.name).join(', ')}`);
    }

    private async registerTransactionManager(): Promise<void> {
        this.transactionManager = await this.injector.get(TransactionManager);
        TransactionManager.setActive(this.transactionManager);
    }

    private async registerMigrations(): Promise<void> {
        const onStart = this.migrationsOnStart();
        const definitions = await (await this.injector.get(MigrationGenerator)).generate();
        const runner = await this.injector.get(MigrationRunner);
        runner.register(definitions);
        if (definitions.length > 0) await this.logger.info(`Migrations registered: ${definitions.map((definition) => definition.id).join(', ')}`);
        await this.warnMigrationsMisconfiguration(definitions.map((definition) => definition.dataSourceName));

        if (onStart === 'verify') {
            const pending = await runner.pending();
            if (pending.length > 0) throw new PendingMigrationsError(pending.map((migration) => `${migration.dataSource}: ${migration.name}`));
        } else if (onStart === 'run') {
            const executed = await runner.run();
            await this.logger.info(`Migrations executed: ${executed.length > 0 ? executed.map((migration) => migration.name).join(', ') : 'none pending'}`);
        }
    }

    private migrationsOnStart(): MigrationsOnStart {
        const override = process.env[MIGRATIONS_ON_START_ENV];
        if (override === undefined || override === '') return this.options.migrations?.onStart ?? 'none';
        if (override !== 'none' && override !== 'verify' && override !== 'run') {
            throw new Error(`Invalid value '${override}' of ${MIGRATIONS_ON_START_ENV}: use none, verify or run.`);
        }
        return override;
    }

    private async warnMigrationsMisconfiguration(decorated: string[]): Promise<void> {
        for (const [name, dataSource] of this.dataSourceConnectionManager.getAllConnections().entries()) {
            const options = dataSource.options;
            if (options.migrationsRun) {
                await this.logger.warn(
                    `Data source '${name}' has 'migrationsRun: true': TypeORM runs its migrations inside initialize(), before the @Migration ones are added and without the lock. Use the 'migrations.onStart' option of the DataPlugin instead.`
                );
            }
            if (dataSource.migrations.length === 0) continue;
            if (options.synchronize) {
                await this.logger.warn(
                    `Data source '${name}' has 'synchronize: true' and migrations: the schema changes made by synchronize and by the migrations can conflict.`
                );
            }
            const transactional =
                (this.options.migrations?.transaction !== undefined && this.options.migrations.transaction !== 'none') ||
                dataSource.migrations.some((migration) => migration.transaction === true);
            if (options.type === 'mongodb' && decorated.includes(name) && transactional) {
                await this.logger.warn(`Data source '${name}' uses MongoDB: its migrations run without a transaction.`);
            }
        }
    }

    private async registerHealthChecks(): Promise<void> {
        if (this.options.healthChecks === false) return;

        const healthEngine = await this.injector.get(HealthEngine);
        for (const [name, dataSource] of this.dataSourceConnectionManager.getAllConnections().entries()) {
            healthEngine.register(new DataSourceHealthIndicator(dataSource), { name: `data:${name}` });
        }
    }

    /** Logs that the Data plugin has started. */
    async onStart(): Promise<void> {
        await this.logger.info(`Plugin started`);
    }

    /** Closes every TypeORM data source created by this plugin. */
    async onStop(): Promise<void> {
        if (this.transactionManager) TransactionManager.clearActive(this.transactionManager);
        await this.dataSourceConnectionManager?.destroyConnections();
        await this.logger.info(`Plugin stopped`);
    }
}
