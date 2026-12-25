---
"@axisparkjs/cli": minor
"@axisparkjs/common": minor
"@axisparkjs/core": minor
"@axisparkjs/data": minor
"@axisparkjs/ddd": minor
"@axisparkjs/di": minor
"@axisparkjs/engine": minor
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

**Generic schemas.** One wrapper class can now document every type it wraps. Use `OpenApiGeneric('T')` as the type of its properties, and `OpenApiGenericOf(Page, { T: Todo })` wherever a schema is expected: in `@OpenApiResponse`, in `@OpenApiProperty` or in the items of an array. The concrete schema has a deterministic name made of the wrapper and its arguments, in the order the wrapper uses them (`PageTodo`, `EnvelopeTodoString`). Every route that uses the same combination shares it, and wrappers can be nested.
