# `@axisparkjs/data`

TypeORM integration for AxiSpark.js. It creates named data sources, generates repositories with derived query methods and runs them in transactions.

The complete guide is in the [Data Plugin documentation](https://axisparkjs.com/docs/category/data-plugin).

## What the package does

- Creates one or more named TypeORM data sources and closes them when the application stops.
- Discovers classes decorated with `@Repository()` and binds them in the dependency injection container.
- Provides `BaseRepository` with the common CRUD operations of the entity, the access by primary key (`findById`, `findByIds`, `existsById`, `deleteById`) and paged queries (`findPage`).
- Implements derived queries from method names, such as `findByStatusOrderByAgeDesc`, `findByNameContainingIgnoreCase`, `countByStatus` or `deleteByStatus`, for SQL databases and MongoDB. A `findBy` method that receives a `PageRequest` resolves with a `Page` with the totals.
- Runs several repository calls in one transaction with the `@Transactional` decorator or the `TransactionManager` service.
- Runs database migrations decorated with `@Migration()`, built by the dependency injection container, with a lock between instances, a startup policy and the `axispark migration:*` commands.

## Install and register

Install the package and the driver of your database (`pg`, `mysql2`, `mongodb`...):

```bash
npm install @axisparkjs/data typeorm pg
```

```ts title="app.ts"
import { AxiSparkFactory } from '@axisparkjs/core';
import { DataPlugin, DataPluginOptionsFactory } from '@axisparkjs/data';
import { Customer } from './customer';

const app = AxiSparkFactory.create({ name: 'Example', basePath: __dirname });

app.use(
    DataPlugin,
    DataPluginOptionsFactory.create({
        dataSources: [
            {
                name: 'PRIMARY',
                options: { type: 'postgres', host: 'localhost', port: 5432, username: 'axispark', password: 'axispark', database: 'axispark', entities: [Customer] }
            }
        ]
    })
);
```

Declare a repository for a TypeORM entity. It can be injected in any injectable class:

```ts title="customer.repository.ts"
import { BaseRepository, Page, PageRequest, Repository } from '@axisparkjs/data';
import { Customer } from './customer';

@Repository({ entity: Customer })
export class CustomerRepository extends BaseRepository<Customer> {
    declare findOneByEmail: (email: string) => Promise<Customer | null>;

    declare countByStatus: (status: string) => Promise<number>;

    declare findByStatus: (status: string, page: PageRequest) => Promise<Page<Customer>>;

    declare deleteByStatus: (status: string) => Promise<number>;
}
```

Run several repository calls in one transaction. If the method throws, none of its changes are persisted:

```ts title="customer.service.ts"
import { Transactional } from '@axisparkjs/data';
import { Injectable } from '@axisparkjs/di';

@Injectable()
export class CustomerService {
    constructor(private readonly customers: CustomerRepository) {}

    @Transactional({ dataSource: 'PRIMARY' })
    async register(customers: Customer[]): Promise<number> {
        await this.customers.save(customers);
        return this.customers.countByStatus('active');
    }
}
```

Write a migration. It is discovered without globs, can inject repositories, and its repository calls join the transaction of the migration:

```ts title="src/migrations/1798761600000-create-customers.migration.ts"
import { DataMigration, Migration } from '@axisparkjs/data';
import { QueryRunner, Table } from 'typeorm';

@Migration({ name: 'create-customers', timestamp: 1798761600000 })
export class CreateCustomersMigration implements DataMigration {
    constructor(private readonly customers: CustomerRepository) {}

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.createTable(new Table({ name: 'customer', columns: [/* ... */] }));
        await this.customers.save({ email: 'admin@example.com', name: 'Admin', status: 'active', age: 30 });
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropTable('customer');
    }
}
```

Run the pending migrations with the CLI, or at startup with the `migrations` options of the plugin (`onStart: 'none' | 'verify' | 'run'`, `transaction: 'all' | 'each' | 'none'`, `lock: { enabled, timeout }`):

```bash
axispark migration:create create-customers
axispark migration:run
axispark migration:revert --steps 1
axispark migration:status
```

The lock is held on its own connection while the migrations run on another one, so the connection pool needs at least two connections.
