import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { Constructable } from '@axisparkjs/di';
import { InvalidMigrationError } from '../errors/invalid-migration-error';
import { MigrationMetadata } from '../metadata/migration-metadata';

/**
 * Marks a class as a database migration. The class should implement {@link DataMigration}. It is discovered by the scanner,
 * built by the dependency injection container, so it can inject repositories and services, and run by TypeORM.
 *
 * The migrations table stores `` `${name}${timestamp}` ``, the format TypeORM expects, so the TypeORM CLI sees the same migrations.
 *
 * @example
 * ```ts
 * @Migration({ name: 'create-customers', timestamp: 1798761600000 })
 * export class CreateCustomersMigration implements DataMigration {
 *     async up(queryRunner: QueryRunner): Promise<void> {
 *         await queryRunner.createTable(new Table({ name: 'customer', columns: [...] }));
 *     }
 *
 *     async down(queryRunner: QueryRunner): Promise<void> {
 *         await queryRunner.dropTable('customer');
 *     }
 * }
 * ```
 *
 * @param data The name, timestamp, data source and transaction mode of the migration.
 * @returns A class decorator that records the metadata and registers the class for injection.
 * @throws InvalidMigrationError When the name is empty or the timestamp does not have 13 digits.
 */
export function Migration(data: Omit<MigrationMetadata, 'target'>): ClassDecorator {
    return (target) => {
        if (typeof data.name !== 'string' || data.name.trim() === '') {
            throw new InvalidMigrationError(target.name, 'the name is required.');
        }
        if (!Number.isSafeInteger(data.timestamp) || String(data.timestamp).length !== 13) {
            throw new InvalidMigrationError(target.name, `the timestamp must have 13 digits (milliseconds since the epoch), got '${data.timestamp}'.`);
        }

        const metadata: MigrationMetadata = {
            target: Metadata.normalizeTarget(target),
            ...data
        };
        Constructable(MetadataKeys.INJECTABLE)(target);
        Metadata.define(MetadataKeys.MIGRATION, metadata, target);
    };
}
