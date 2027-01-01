import { AxiSparkFactory } from '@axisparkjs/core';
import { DataPlugin, DataPluginOptionsFactory, MigrationsOptions } from '@axisparkjs/data';
import { ConsoleTransport, LogLevel, SimpleFormatter } from '@axisparkjs/logger';
import { Product } from './entities/product';

/** Creates the application with the given migration settings. */
export const createApp = (migrations: MigrationsOptions = {}) => {
    const app = AxiSparkFactory.create({
        name: 'Migrating Databases App',
        basePath: __dirname,
        logTransports: [new ConsoleTransport({ minLevel: LogLevel.Warn, formatter: new SimpleFormatter() })]
    });

    app.use(
        DataPlugin,
        DataPluginOptionsFactory.create({
            dataSources: [
                {
                    name: 'PRIMARY',
                    options: {
                        type: 'postgres',
                        host: 'localhost',
                        port: 5432,
                        username: 'axispark',
                        password: 'axispark',
                        database: 'axispark_testing',
                        entities: [Product],
                        migrationsTableName: 'migrating_databases_migrations',
                        synchronize: false,
                        logging: false
                    }
                }
            ],
            healthChecks: false,
            migrations: { lock: { timeout: 5_000 }, ...migrations }
        })
    );
    return app;
};

// The CLI loads this export: `axispark migration:run --entry src/app.ts`.
export const app = createApp();
