import { IrreversibleMigrationError } from '../errors/irreversible-migration-error';
import { TransactionContext } from '../transactions/transaction-context';
import { MigrationAdapter } from './migration-adapter';

describe('MigrationAdapter', () => {
    const dataSource = { options: { type: 'postgres' } } as any;
    const manager = {} as any;
    const queryRunner = { manager } as any;

    it('runs up and down with the entity manager of the migration as the active transaction', async () => {
        const seen: unknown[] = [];
        const migration = {
            up: jest.fn(async () => seen.push(TransactionContext.getEntityManager(dataSource))),
            down: jest.fn(async function (this: unknown) {
                seen.push(this === migration, TransactionContext.getEntityManager(dataSource));
            })
        };
        const adapter = new MigrationAdapter('create-customers1798761600000', migration, dataSource);

        await adapter.up(queryRunner);
        await adapter.down(queryRunner);

        expect(adapter.name).toBe('create-customers1798761600000');
        expect(migration.up).toHaveBeenCalledWith(queryRunner);
        expect(migration.down).toHaveBeenCalledWith(queryRunner);
        expect(seen).toEqual([manager, true, manager]);
        expect(TransactionContext.isActive(dataSource)).toBe(false);
    });

    it('sets the transaction option only when the migration overrides it', () => {
        expect('transaction' in new MigrationAdapter('a1798761600000', { up: jest.fn() }, dataSource)).toBe(false);
        expect(new MigrationAdapter('a1798761600000', { up: jest.fn() }, dataSource, false).transaction).toBe(false);
        expect(new MigrationAdapter('a1798761600000', { up: jest.fn() }, dataSource, true).transaction).toBe(true);
    });

    it('rejects reverting a migration without down', async () => {
        const adapter = new MigrationAdapter('a1798761600000', { up: jest.fn() }, dataSource);

        await expect(adapter.down(queryRunner)).rejects.toBeInstanceOf(IrreversibleMigrationError);
    });
});
