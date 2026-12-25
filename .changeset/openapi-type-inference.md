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

**OpenAPI type inference.** The OpenAPI document infers more from the code. A route without a success response documents the schema of its return type (for methods with an explicit, non-`Promise`, return type), or of a new `@OpenApiResponse({ type })` without `statusCode`. `@OpenApiProperty()` accepts TypeScript enums (`enum: Status`, numeric reverse mappings ignored) with an optional `enumName` for a reusable schema, `type: 'object'` with `additionalProperties` for maps, `title`, `readOnly`, `writeOnly`, `deprecated`, number `format` and `multipleOf`, and `oneOf` / `anyOf` / `allOf` with a `discriminator` in properties and responses. A schema class that extends another one is documented with `allOf` and a `$ref` to its parent (the new `inheritance: 'flatten'` option keeps every property in the class). Query parameters typed with a schema class are documented as `deepObject`, arrays with `style: form`, `Date` parameters with `format: date-time`, and request bodies are `required`, also for primitive and array bodies.
