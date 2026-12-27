---
"@axisparkjs/cli": minor
"@axisparkjs/common": minor
"@axisparkjs/core": minor
"@axisparkjs/data": minor
"@axisparkjs/ddd": minor
"@axisparkjs/di": minor
"@axisparkjs/engine": minor
"@axisparkjs/graphql": minor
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

**GraphQL transport.** New `@axisparkjs/graphql` package that serves a GraphQL API whose fields are resolved by the classes decorated with `@GraphQLResolver()`. The schema (SDL) is the contract: `@Query()`, `@Mutation()`, `@Subscription()` and `@ResolveField()` bind methods to its fields, and the application fails at startup when they do not match. Every decorated field runs through the execution engine with its middlewares, guards, interceptors, filters, pipes, `@Signal()`, timeouts, rate limits and cache, and receives its values with `@Args()`, `@Parent()`, `@Info()`, `@GraphQLRequest()` and `GraphQLContext()`. The fields of an operation share one scoped container, for DataLoaders. Queries and mutations are served over HTTP with `graphql-http`, and subscriptions over WebSocket with `graphql-ws`, mounted on the server of the `HttpPlugin`, next to its routes and the WebSocket and MCP plugins, or on their own port. Errors are returned in `errors` with their `path` and `extensions.code`, next to the partial data: `GraphQLRequestError` subclasses, validation, security, timeout and HTTP errors are mapped, and unknown errors are masked. The plugin also serves GraphiQL, and limits the depth and the introspection of the documents. The `TelemetryPlugin` traces the fields with the `graphql.*` attributes.
