import { DataMigration, Migration } from '@axisparkjs/data';
import { QueryRunner, Table } from 'typeorm';
import { ProductRepository } from '../repositories/product.repository';

// The repository is injected, and its calls join the transaction of the migration.
@Migration({ name: 'create-products', timestamp: 1798761600000 })
export class CreateProductsMigration implements DataMigration {
    constructor(private readonly products: ProductRepository) {}

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.createTable(
            new Table({
                name: 'migrating_product',
                columns: [
                    { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
                    { name: 'name', type: 'varchar' },
                    { name: 'stock', type: 'integer' }
                ]
            })
        );
        await this.products.save([
            { name: 'Keyboard', stock: 10 },
            { name: 'Mouse', stock: 25 },
            { name: 'Screen', stock: 4 }
        ]);
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropTable('migrating_product');
    }
}
