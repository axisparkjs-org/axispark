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

**OpenAPI operation decorators.** New decorators to describe the operations of the OpenAPI document: `@OpenApiOperation()` sets the `summary`, `description`, `operationId`, `deprecated` and `externalDocs` of a route; `@OpenApiTags()` tags a controller or a route (by default, each operation is tagged with the name of its controller without `Controller`); `@OpenApiExclude()` hides a controller or a route; `@OpenApiParam()`, `@OpenApiQuery()`, `@OpenApiHeader()` and `@OpenApiCookie()` describe parameters, or add parameters that are not in the signature; and `@OpenApiBody()` describes the request body, with its media types. `@OpenApiResponse()` and `@OpenApiBody()` accept named `examples`. The new `defaultSummary` and `defaultTags` options disable the generated summaries and tags.
