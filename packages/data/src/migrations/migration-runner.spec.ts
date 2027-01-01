import { MigrationExecutor } from 'typeorm';
import { MigrationAdapter } from './migration-adapter';
import { MigrationDefinition } from './migration-definition';
import { MigrationRunner } from './migration-runner';

jest.mock('typeorm', () => ({ ...jest.requireActual('typeorm'), MigrationExecutor: jest.fn() }));

const executorConstructor = jest.mocked(MigrationExecutor);

describe('MigrationRunner', () => {
    const lock = { run: jest.fn((_name: string, _dataSource: unknown, _options: unknown, callback: () => Promise<unknown>) => callback()) };
    let executed: Map<unknown, { name: string; timestamp: number | string }[]>;

    const dataSource = (name: string, migrations: object[] = [], options: object = {}) =>
        ({
            name,
            options: { type: 'postgres', ...options },
            migrations,
            runMigrations: jest.fn(async () => []),
            undoLastMigration: jest.fn(async () => undefined)
        }) as any;
    const runner = (connections: Map<string, any>, migrations?: object) =>
        new MigrationRunner(
            { getAllConnections: () => new Map(connections), getConnection: (name: string) => connections.get(name) } as any,
            lock as any,
            { dataSources: [], migrations } as any
        );
    const migration = (name: string, transaction?: boolean) => new MigrationAdapter(name, { up: jest.fn() }, {} as any, transaction);

    beforeEach(() => {
        jest.clearAllMocks();
        executed = new Map();
        executorConstructor.mockImplementation((source: unknown) => ({ getExecutedMigrations: jest.fn(async () => [...(executed.get(source) ?? [])]) }) as any);
    });

    it('adds the decorated migrations to their data sources once', () => {
        const primary = dataSource('primary', [{ name: 'Existing1798761500000' }]);
        const adapter = migration('a1798761600000');
        const definition = new MigrationDefinition(class {}, 'a1798761600000', 1798761600000, 'PRIMARY', adapter);
        const migrationRunner = runner(new Map([['PRIMARY', primary]]));

        migrationRunner.register([definition]);
        migrationRunner.register([definition]);

        expect(primary.migrations).toEqual([{ name: 'Existing1798761500000' }, adapter]);
        expect(() => migrationRunner.register([new MigrationDefinition(class {}, 'b', 1, 'OTHER', adapter)])).toThrow("Data source 'OTHER' not found.");
    });

    it('runs the migrations of every data source that has them, inside the lock', async () => {
        const primary = dataSource('primary', [migration('a1798761600000')]);
        const reporting = dataSource('reporting', [migration('b1798761600001')], { migrationsTransactionMode: 'all' });
        const empty = dataSource('empty');
        primary.runMigrations.mockResolvedValue([{ name: 'a1798761600000', timestamp: 1798761600000 }]);
        const connections = new Map([
            ['PRIMARY', primary],
            ['REPORTING', reporting],
            ['EMPTY', empty]
        ]);

        const result = await runner(connections, { lock: { timeout: 10 } }).run();

        expect(result).toEqual([{ dataSource: 'PRIMARY', name: 'a1798761600000', timestamp: 1798761600000, executed: true }]);
        expect(lock.run).toHaveBeenCalledWith('PRIMARY', primary, { timeout: 10 }, expect.any(Function));
        expect(primary.runMigrations).toHaveBeenCalledWith({ transaction: 'each' });
        expect(reporting.runMigrations).toHaveBeenCalledWith({ transaction: 'all' });
        expect(empty.runMigrations).not.toHaveBeenCalled();
    });

    it('runs the migrations of one data source with the transaction mode of the options', async () => {
        const primary = dataSource('primary');
        const reporting = dataSource('reporting', [migration('b1798761600001')]);
        const connections = new Map([
            ['PRIMARY', primary],
            ['REPORTING', reporting]
        ]);

        await runner(connections, { transaction: 'none' }).run('REPORTING');

        expect(lock.run).toHaveBeenCalledWith('REPORTING', reporting, {}, expect.any(Function));
        expect(reporting.runMigrations).toHaveBeenCalledWith({ transaction: 'none' });
        expect(primary.runMigrations).not.toHaveBeenCalled();
        await expect(runner(connections).run('OTHER')).rejects.toThrow("Data source 'OTHER' not found.");
    });

    it('lists the migrations in the code and in the database, in timestamp order', async () => {
        class LegacyMigration1798761500000 {
            async up() {}
            async down() {}
        }
        const primary = dataSource('primary', [migration('b1798761600001'), new LegacyMigration1798761500000(), migration('a1798761600000')]);
        executed.set(primary, [
            { name: 'a1798761600000', timestamp: 1798761600000 },
            { name: 'removed1798761400000', timestamp: '1798761400000' }
        ]);
        const migrationRunner = runner(new Map([['PRIMARY', primary]]));

        await expect(migrationRunner.status()).resolves.toEqual([
            { dataSource: 'PRIMARY', name: 'removed1798761400000', timestamp: 1798761400000, executed: true },
            { dataSource: 'PRIMARY', name: 'LegacyMigration1798761500000', timestamp: 1798761500000, executed: false },
            { dataSource: 'PRIMARY', name: 'a1798761600000', timestamp: 1798761600000, executed: true },
            { dataSource: 'PRIMARY', name: 'b1798761600001', timestamp: 1798761600001, executed: false }
        ]);
        await expect(migrationRunner.pending('PRIMARY')).resolves.toEqual([
            expect.objectContaining({ name: 'LegacyMigration1798761500000' }),
            expect.objectContaining({ name: 'b1798761600001' })
        ]);
        expect(executorConstructor).toHaveBeenCalledWith(primary);
    });

    it('reverts the last migrations, with the transaction of each one', async () => {
        const primary = dataSource('primary', [migration('a1798761600000', false), migration('b1798761600001')]);
        executed.set(primary, [
            { name: 'b1798761600001', timestamp: 1798761600001 },
            { name: 'a1798761600000', timestamp: 1798761600000 },
            { name: 'old1798761500000', timestamp: 1798761500000 }
        ]);
        primary.undoLastMigration.mockImplementation(async () => {
            executed.get(primary)?.shift();
        });

        const reverted = await runner(new Map([['PRIMARY', primary]])).revert(undefined, 3);

        expect(reverted.map((status) => [status.name, status.executed])).toEqual([
            ['b1798761600001', false],
            ['a1798761600000', false],
            ['old1798761500000', false]
        ]);
        expect(primary.undoLastMigration.mock.calls).toEqual([[{ transaction: 'all' }], [{ transaction: 'none' }], [{ transaction: 'all' }]]);
        expect(lock.run).toHaveBeenCalledTimes(1);
    });

    it('reverts without a transaction in none mode, and stops when nothing is executed', async () => {
        const primary = dataSource('primary', [migration('a1798761600000')]);
        executed.set(primary, [{ name: 'a1798761600000', timestamp: 1798761600000 }]);
        primary.undoLastMigration.mockImplementation(async () => {
            executed.get(primary)?.shift();
        });

        const reverted = await runner(new Map([['PRIMARY', primary]]), { transaction: 'none' }).revert('PRIMARY', 5);

        expect(reverted).toEqual([{ dataSource: 'PRIMARY', name: 'a1798761600000', timestamp: 1798761600000, executed: false }]);
        expect(primary.undoLastMigration).toHaveBeenCalledTimes(1);
        expect(primary.undoLastMigration).toHaveBeenCalledWith({ transaction: 'none' });
    });

    it('requires the data source to revert when there are several', async () => {
        const connections = new Map([
            ['PRIMARY', dataSource('primary')],
            ['REPORTING', dataSource('reporting')]
        ]);

        await expect(runner(connections).revert()).rejects.toThrow("The 'dataSource' migration option is required when 2 data sources are configured.");
    });
});
