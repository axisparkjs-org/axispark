import { ClassRegistry } from '@axisparkjs/di';
import { Migration } from '../decorators/migration';
import { MigrationAdapter } from './migration-adapter';
import { MigrationGenerator } from './migration-generator';

describe('MigrationGenerator', () => {
    const primary = { name: 'primary' } as any;
    const reporting = { name: 'reporting' } as any;
    const registered: Function[] = [];

    const migration = (options: Parameters<typeof Migration>[0]) => {
        const target = class {
            up = jest.fn();
        };
        Object.defineProperty(target, 'name', { value: `${options.name}Migration` });
        Migration(options)(target);
        registered.push(target);
        return target;
    };
    const generator = (connections: Map<string, any>) => {
        const injector = { get: jest.fn(async (target: new () => object) => new target()) };
        return { injector, generator: new MigrationGenerator({ getAllConnections: () => connections } as any, injector as any) };
    };

    afterEach(() => {
        registered.splice(0).forEach((target) => ClassRegistry.remove(target));
    });

    it('builds the definitions sorted by timestamp, with the instances of the injector', async () => {
        const second = migration({ name: 'add-index', timestamp: 1798761600001, transaction: false });
        const first = migration({ name: 'create-customers', timestamp: 1798761600000 });
        const { injector, generator: migrationGenerator } = generator(new Map([['PRIMARY', primary]]));

        const definitions = await migrationGenerator.generate();

        expect(definitions.map((definition) => [definition.target, definition.id, definition.timestamp, definition.dataSourceName])).toEqual([
            [first, 'create-customers1798761600000', 1798761600000, 'PRIMARY'],
            [second, 'add-index1798761600001', 1798761600001, 'PRIMARY']
        ]);
        expect(definitions[0].instance).toBeInstanceOf(MigrationAdapter);
        expect(definitions[0].instance.name).toBe('create-customers1798761600000');
        expect(definitions[0].instance.transaction).toBeUndefined();
        expect(definitions[1].instance.transaction).toBe(false);
        expect(injector.get).toHaveBeenCalledWith(first);
        expect(injector.get).toHaveBeenCalledWith(second);
    });

    it('assigns each migration to its data source', async () => {
        migration({ name: 'report', timestamp: 1798761600000, dataSource: 'REPORTING' });
        const { generator: migrationGenerator } = generator(
            new Map([
                ['PRIMARY', primary],
                ['REPORTING', reporting]
            ])
        );

        const [definition] = await migrationGenerator.generate();

        expect(definition.dataSourceName).toBe('REPORTING');
    });

    it('requires the data source when there are several, and rejects unknown ones', async () => {
        migration({ name: 'report', timestamp: 1798761600000 });
        const connections = new Map([
            ['PRIMARY', primary],
            ['REPORTING', reporting]
        ]);

        await expect(generator(connections).generator.generate()).rejects.toThrow(
            "Migration reportMigration: The 'dataSource' migration option is required when 2 data sources are configured."
        );

        registered.splice(0).forEach((target) => ClassRegistry.remove(target));
        migration({ name: 'report', timestamp: 1798761600000, dataSource: 'OTHER' });
        await expect(generator(connections).generator.generate()).rejects.toThrow("Migration reportMigration: Data source 'OTHER' not found.");
    });

    it('rejects two migrations of a data source with the same name and timestamp', async () => {
        migration({ name: 'report', timestamp: 1798761600000, dataSource: 'PRIMARY' });
        migration({ name: 'report', timestamp: 1798761600000, dataSource: 'REPORTING' });
        migration({ name: 'report', timestamp: 1798761600000, dataSource: 'PRIMARY' });
        const { generator: migrationGenerator } = generator(
            new Map([
                ['PRIMARY', primary],
                ['REPORTING', reporting]
            ])
        );

        await expect(migrationGenerator.generate()).rejects.toThrow(
            "Migrations reportMigration and reportMigration have the same name and timestamp: 'report1798761600000'."
        );
    });
});
