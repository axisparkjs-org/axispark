import { InvalidMigrationError } from './invalid-migration-error';
import { IrreversibleMigrationError } from './irreversible-migration-error';
import { MigrationLockTimeoutError } from './migration-lock-timeout-error';
import { PendingMigrationsError } from './pending-migrations-error';

describe('migration errors', () => {
    it('describe the problem and have their own names', () => {
        const errors = [
            new InvalidMigrationError('CreateCustomers', 'the name is required.'),
            new IrreversibleMigrationError('create-customers1798761600000'),
            new MigrationLockTimeoutError('PRIMARY', 1000),
            new PendingMigrationsError(['PRIMARY: a1798761600000', 'PRIMARY: b1798761600001'])
        ];

        expect(errors.map((error) => [error.name, error.message])).toEqual([
            ['InvalidMigrationError', 'Migration CreateCustomers is not valid: the name is required.'],
            ['IrreversibleMigrationError', 'Migration create-customers1798761600000 cannot be reverted: it does not implement the down method.'],
            [
                'MigrationLockTimeoutError',
                "The migrations lock of data source 'PRIMARY' was not acquired in 1000 ms: another instance is running the migrations."
            ],
            [
                'PendingMigrationsError',
                'There are 2 pending migrations: PRIMARY: a1798761600000, PRIMARY: b1798761600001. Run them before starting the application.'
            ]
        ]);
        expect(errors.every((error) => error instanceof Error)).toBe(true);
    });
});
