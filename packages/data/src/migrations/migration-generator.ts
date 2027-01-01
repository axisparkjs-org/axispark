import { ClassType, Generator, Metadata, MetadataKeys } from '@axisparkjs/common';
import { ClassRegistry, Injectable, Injector } from '@axisparkjs/di';
import { DataSourceConnectionManager } from '../connections';
import { DataSourceSelector } from '../connections/data-source-selector';
import { MigrationMetadata } from '../metadata/migration-metadata';
import { DataMigration } from './data-migration';
import { MigrationAdapter } from './migration-adapter';
import { MigrationDefinition } from './migration-definition';

/** Builds the definitions of the classes decorated with `@Migration`, with their instances created by the dependency injection container. */
@Injectable()
export class MigrationGenerator implements Generator<Promise<MigrationDefinition[]>> {
    constructor(
        private readonly dataSourceConnectionManager: DataSourceConnectionManager,
        private readonly injector: Injector
    ) {}

    /**
     * Returns the migration definitions, sorted by timestamp.
     * @throws Error When a data source is missing or unknown, or two migrations of a data source have the same name and timestamp.
     */
    async generate(): Promise<MigrationDefinition[]> {
        const selector = new DataSourceSelector(this.dataSourceConnectionManager.getAllConnections(), 'migration');
        const definitions: MigrationDefinition[] = [];
        const ids = new Map<string, ClassType>();

        for (const target of ClassRegistry.getWithMetadata(MetadataKeys.MIGRATION)) {
            const metadata = Metadata.get<MigrationMetadata>(MetadataKeys.MIGRATION, target) as MigrationMetadata;
            const [dataSourceName, dataSource] = this.select(selector, metadata, target);
            const id = `${metadata.name}${metadata.timestamp}`;

            const key = `${dataSourceName}\u0000${id}`;
            const duplicate = ids.get(key);
            if (duplicate) throw new Error(`Migrations ${duplicate.name} and ${target.name} have the same name and timestamp: '${id}'.`);
            ids.set(key, target);

            const instance = await this.injector.get(target as ClassType<DataMigration>);
            definitions.push(
                new MigrationDefinition(target, id, metadata.timestamp, dataSourceName, new MigrationAdapter(id, instance, dataSource, metadata.transaction))
            );
        }
        return definitions.sort((a, b) => a.timestamp - b.timestamp);
    }

    private select(selector: DataSourceSelector, metadata: MigrationMetadata, target: ClassType) {
        try {
            return selector.select(metadata.dataSource);
        } catch (error) {
            throw new Error(`Migration ${target.name}: ${(error as Error).message}`, { cause: error });
        }
    }
}
