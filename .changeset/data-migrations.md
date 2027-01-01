---
"@axisparkjs/cli": minor
"@axisparkjs/common": minor
"@axisparkjs/core": minor
"@axisparkjs/data": minor
"@axisparkjs/ddd": minor
"@axisparkjs/di": minor
"@axisparkjs/engine": minor
"@axisparkjs/graphql": minor
"@axisparkjs/grpc": minor
"@axisparkjs/http": minor
"@axisparkjs/http-express": minor
"@axisparkjs/http-fastify": minor
"@axisparkjs/kafka": minor
"@axisparkjs/logger": minor
"@axisparkjs/mcp": minor
"@axisparkjs/openapi": minor
"@axisparkjs/rabbitmq": minor
"@axisparkjs/redis": minor
"@axisparkjs/schedule": minor
"@axisparkjs/security": minor
"@axisparkjs/store": minor
"@axisparkjs/telemetry": minor
"@axisparkjs/test": minor
"@axisparkjs/websocket": minor
"@axisparkjs/websocket-socketio": minor
"@axisparkjs/websocket-ws": minor
---

**Database migrations.** New `@Migration()` decorator in `@axisparkjs/data`: the migrations are discovered by the scanner without globs, so they also work in bundled applications, are built by the dependency injection container, so they can inject repositories and services, and run with the `MigrationExecutor` of TypeORM, in its `migrations` table. The repositories and `@Transactional` methods used by a migration join its transaction. A lock by driver (PostgreSQL, CockroachDB, MySQL, MariaDB, SQL Server, Oracle and MongoDB) prevents two instances from running the same migrations. The new `migrations` options of the `DataPlugin` choose what happens at startup (`onStart: 'none' | 'verify' | 'run'`, `'none'` by default), the transaction mode and the lock, and the `MigrationRunner` service runs, reverts and lists them. The CLI adds the `migration:create`, `migration:run`, `migration:revert` and `migration:status` commands.
