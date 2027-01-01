import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { ClassRegistry } from '@axisparkjs/di';
import { InvalidMigrationError } from '../errors/invalid-migration-error';
import { Migration } from './migration';

describe('@Migration', () => {
    class CreateCustomersMigration {}

    afterAll(() => {
        ClassRegistry.remove(CreateCustomersMigration);
    });

    it('stores the metadata and marks the migration injectable', () => {
        Migration({ name: 'create-customers', timestamp: 1798761600000, dataSource: 'PRIMARY', transaction: false })(CreateCustomersMigration);

        expect(Metadata.get(MetadataKeys.MIGRATION, CreateCustomersMigration)).toEqual({
            target: CreateCustomersMigration,
            name: 'create-customers',
            timestamp: 1798761600000,
            dataSource: 'PRIMARY',
            transaction: false
        });
        expect(Metadata.has(MetadataKeys.INJECTABLE, CreateCustomersMigration)).toBe(true);
        expect(ClassRegistry.has(CreateCustomersMigration)).toBe(true);
    });

    it.each([
        [{ name: '', timestamp: 1798761600000 }, 'the name is required.'],
        [{ name: ' ', timestamp: 1798761600000 }, 'the name is required.'],
        [{ name: 'a', timestamp: 179876160000 }, "the timestamp must have 13 digits (milliseconds since the epoch), got '179876160000'."],
        [{ name: 'a', timestamp: 1798761600000.5 }, 'the timestamp must have 13 digits'],
        [{ name: 'a', timestamp: '1798761600000' as any }, 'the timestamp must have 13 digits']
    ])('rejects invalid options %j', (options, message) => {
        class InvalidMigration {}

        expect(() => Migration(options)(InvalidMigration)).toThrow(InvalidMigrationError);
        expect(() => Migration(options)(InvalidMigration)).toThrow(message);
        expect(ClassRegistry.has(InvalidMigration)).toBe(false);
    });
});
