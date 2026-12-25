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

**Constraints declared once.** The OpenAPI document now includes the constraints that are validated at runtime, so you no longer declare them twice. The pipe steps of a parameter set its schema: `ParseInt` gives `integer`, `ParseUuid` gives `format: uuid`, `ParseEnum` gives `enum`, `ParseArray` gives `items`, `minItems` and `maxItems`, `Default` gives `default`, `Range` gives `minimum` and `maximum`, and so on. A query or header parameter becomes required when its pipe rejects a missing value. The `class-validator` decorators of a schema class, the ones `ValidateSchema` enforces, set the types, formats, limits and `required` list of its properties, and a body validated with `ValidateSchema` is marked as required. Values written with the `@OpenApi*` decorators still take precedence. To keep the previous output, set `inferConstraints: false`.
