import { QueryRunner } from 'typeorm';

/**
 * A database migration, decorated with {@link Migration}. Both methods receive the TypeORM `QueryRunner` of the migration.
 * Repositories and `@Transactional` methods called from them join the transaction of the migration.
 */
export interface DataMigration {
    /** Applies the migration. */
    up(queryRunner: QueryRunner): Promise<unknown>;
    /** Reverts the migration. Without it, reverting the migration throws `IrreversibleMigrationError`. */
    down?(queryRunner: QueryRunner): Promise<unknown>;
}
