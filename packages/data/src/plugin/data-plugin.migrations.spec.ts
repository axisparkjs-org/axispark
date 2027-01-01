import { HealthEngine } from '@axisparkjs/core';
import { DataSourceConnectionManager } from '../connections';
import { PendingMigrationsError } from '../errors/pending-migrations-error';
import { MigrationAdapter } from '../migrations/migration-adapter';
import { MigrationDefinition } from '../migrations/migration-definition';
import { MigrationGenerator } from '../migrations/migration-generator';
import { MigrationRunner } from '../migrations/migration-runner';
import { MIGRATIONS_ON_START_ENV } from '../migrations/migrations-options';
import { RepositoryGenerator } from '../repository/repository-generator';
import { TransactionManager } from '../transactions/transaction-manager';
import { DataPlugin } from './data-plugin';

describe('DataPlugin migrations', () => {
    const childLogger = { info: jest.fn().mockResolvedValue(undefined), warn: jest.fn().mockResolvedValue(undefined) };
    const logger = { child: jest.fn().mockReturnValue(childLogger) };
    const migrationGenerator = { generate: jest.fn() };
    const migrationRunner = { register: jest.fn(), pending: jest.fn(), run: jest.fn() };
    let connections: Map<string, any>;

    const register = async (migrations?: object) => {
        const connectionManager = {
            createConnections: jest.fn().mockResolvedValue(undefined),
            getAllConnections: jest.fn(() => connections),
            destroyConnections: jest.fn().mockResolvedValue(undefined)
        };
        const services = new Map<unknown, unknown>([
            [DataSourceConnectionManager, connectionManager],
            [RepositoryGenerator, { generate: jest.fn().mockResolvedValue([]) }],
            [TransactionManager, {}],
            [MigrationGenerator, migrationGenerator],
            [MigrationRunner, migrationRunner],
            [HealthEngine, { register: jest.fn() }]
        ]);
        const plugin = new DataPlugin(logger as any, { get: jest.fn(async (token: unknown) => services.get(token)) } as any);
        await plugin.onRegister({ container: { bind: jest.fn() } } as any, { dataSources: [], migrations } as any);
        return plugin;
    };

    const definition = (id: string, dataSourceName = 'PRIMARY') =>
        new MigrationDefinition(class {}, id, Number(id.slice(-13)), dataSourceName, new MigrationAdapter(id, { up: jest.fn() }, {} as any));

    beforeEach(() => {
        jest.clearAllMocks();
        delete process.env[MIGRATIONS_ON_START_ENV];
        connections = new Map([['PRIMARY', { options: { type: 'postgres' }, migrations: [] }]]);
        migrationGenerator.generate.mockResolvedValue([]);
        migrationRunner.pending.mockResolvedValue([]);
        migrationRunner.run.mockResolvedValue([]);
    });

    afterAll(() => {
        delete process.env[MIGRATIONS_ON_START_ENV];
    });

    it('registers the decorated migrations and does not run them by default', async () => {
        const definitions = [definition('create-customers1798761600000')];
        migrationGenerator.generate.mockResolvedValue(definitions);

        await register();

        expect(migrationRunner.register).toHaveBeenCalledWith(definitions);
        expect(childLogger.info).toHaveBeenCalledWith('Migrations registered: create-customers1798761600000');
        expect(migrationRunner.pending).not.toHaveBeenCalled();
        expect(migrationRunner.run).not.toHaveBeenCalled();
    });

    it("fails with the pending migrations when onStart is 'verify'", async () => {
        migrationRunner.pending.mockResolvedValue([{ dataSource: 'PRIMARY', name: 'a1798761600000', timestamp: 1798761600000, executed: false }]);

        const error = await register({ onStart: 'verify' }).catch((error: unknown) => error);

        expect(error).toBeInstanceOf(PendingMigrationsError);
        expect((error as PendingMigrationsError).pending).toEqual(['PRIMARY: a1798761600000']);
        expect((error as Error).message).toBe('There are 1 pending migrations: PRIMARY: a1798761600000. Run them before starting the application.');
    });

    it("starts when onStart is 'verify' and no migration is pending", async () => {
        await expect(register({ onStart: 'verify' })).resolves.toBeInstanceOf(DataPlugin);
    });

    it("runs the pending migrations when onStart is 'run'", async () => {
        migrationRunner.run.mockResolvedValueOnce([{ name: 'a1798761600000' }, { name: 'b1798761600001' }]).mockResolvedValueOnce([]);

        await register({ onStart: 'run' });
        await register({ onStart: 'run' });

        expect(migrationRunner.run).toHaveBeenCalledTimes(2);
        expect(childLogger.info).toHaveBeenCalledWith('Migrations executed: a1798761600000, b1798761600001');
        expect(childLogger.info).toHaveBeenCalledWith('Migrations executed: none pending');
    });

    it('uses the environment variable instead of the onStart option', async () => {
        process.env[MIGRATIONS_ON_START_ENV] = 'none';
        await register({ onStart: 'run' });
        expect(migrationRunner.run).not.toHaveBeenCalled();

        process.env[MIGRATIONS_ON_START_ENV] = 'run';
        await register();
        expect(migrationRunner.run).toHaveBeenCalledTimes(1);

        process.env[MIGRATIONS_ON_START_ENV] = '';
        await register({ onStart: 'verify' });
        expect(migrationRunner.pending).toHaveBeenCalledTimes(1);
    });

    it('rejects an invalid value of the environment variable', async () => {
        process.env[MIGRATIONS_ON_START_ENV] = 'always';

        await expect(register()).rejects.toThrow(`Invalid value 'always' of ${MIGRATIONS_ON_START_ENV}: use none, verify or run.`);
    });

    it('warns about migrationsRun, synchronize with migrations and MongoDB transactions', async () => {
        migrationGenerator.generate.mockResolvedValue([definition('a1798761600000', 'MONGO')]);
        connections = new Map<string, any>([
            ['PRIMARY', { options: { type: 'postgres', migrationsRun: true }, migrations: [] }],
            ['SYNC', { options: { type: 'postgres', synchronize: true }, migrations: [{}] }],
            ['MONGO', { options: { type: 'mongodb' }, migrations: [{ transaction: true }] }],
            ['OTHER_MONGO', { options: { type: 'mongodb' }, migrations: [{ transaction: true }] }]
        ]);

        await register();

        const warnings = childLogger.warn.mock.calls.map(([message]) => message);
        expect(warnings).toEqual([
            expect.stringContaining("Data source 'PRIMARY' has 'migrationsRun: true'"),
            expect.stringContaining("Data source 'SYNC' has 'synchronize: true' and migrations"),
            "Data source 'MONGO' uses MongoDB: its migrations run without a transaction."
        ]);
    });

    it('warns about MongoDB when the transaction mode of the options is enabled', async () => {
        migrationGenerator.generate.mockResolvedValue([definition('a1798761600000', 'MONGO')]);
        connections = new Map<string, any>([['MONGO', { options: { type: 'mongodb' }, migrations: [{}] }]]);

        await register({ transaction: 'none' });
        expect(childLogger.warn).not.toHaveBeenCalled();

        await register({ transaction: 'each' });
        expect(childLogger.warn).toHaveBeenCalledWith("Data source 'MONGO' uses MongoDB: its migrations run without a transaction.");
    });
});
