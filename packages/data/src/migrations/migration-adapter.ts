import { DataSource, MigrationInterface, QueryRunner } from 'typeorm';
import { IrreversibleMigrationError } from '../errors/irreversible-migration-error';
import { TransactionContext } from '../transactions/transaction-context';
import { DataMigration } from './data-migration';

/**
 * Adapts a {@link DataMigration} to the `MigrationInterface` of TypeORM. It runs `up` and `down` with the entity manager of the
 * migration registered in the {@link TransactionContext}, so repositories and `@Transactional` methods join its transaction.
 */
export class MigrationAdapter implements MigrationInterface {
    /** Whether the migration runs in a transaction; `undefined` follows the transaction mode. */
    declare readonly transaction?: boolean;

    /**
     * Creates the adapter.
     * @param name The name that TypeORM stores: the name of the migration followed by its timestamp.
     * @param migration The migration instance.
     * @param dataSource The data source the migration belongs to.
     * @param transaction Whether the migration runs in a transaction, if the migration overrides the transaction mode.
     */
    constructor(
        readonly name: string,
        private readonly migration: DataMigration,
        private readonly dataSource: DataSource,
        transaction?: boolean
    ) {
        if (transaction !== undefined) this.transaction = transaction;
    }

    /** Applies the migration. */
    up(queryRunner: QueryRunner): Promise<unknown> {
        return TransactionContext.run(this.dataSource, queryRunner.manager, () => this.migration.up(queryRunner));
    }

    /** Reverts the migration. */
    down(queryRunner: QueryRunner): Promise<unknown> {
        const down = this.migration.down;
        if (typeof down !== 'function') return Promise.reject(new IrreversibleMigrationError(this.name));
        return TransactionContext.run(this.dataSource, queryRunner.manager, () => down.call(this.migration, queryRunner));
    }
}
