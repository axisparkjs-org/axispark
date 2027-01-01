import { DataMigration, Migration } from '@axisparkjs/data';
import { QueryRunner } from 'typeorm';

// CREATE INDEX CONCURRENTLY cannot run inside a transaction.
@Migration({ name: 'index-product-names', timestamp: 1798761600001, transaction: false })
export class IndexProductNamesMigration implements DataMigration {
    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('CREATE INDEX CONCURRENTLY "IDX_migrating_product_name" ON "migrating_product" ("name")');
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP INDEX CONCURRENTLY "IDX_migrating_product_name"');
    }
}
