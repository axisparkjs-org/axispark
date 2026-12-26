---
"@axisparkjs/cli": patch
"@axisparkjs/common": patch
"@axisparkjs/core": patch
"@axisparkjs/data": patch
"@axisparkjs/ddd": patch
"@axisparkjs/di": patch
"@axisparkjs/engine": patch
"@axisparkjs/http": patch
"@axisparkjs/http-express": patch
"@axisparkjs/http-fastify": patch
"@axisparkjs/kafka": patch
"@axisparkjs/logger": patch
"@axisparkjs/mcp": patch
"@axisparkjs/openapi": patch
"@axisparkjs/rabbitmq": patch
"@axisparkjs/redis": patch
"@axisparkjs/schedule": patch
"@axisparkjs/security": patch
"@axisparkjs/store": patch
"@axisparkjs/telemetry": patch
"@axisparkjs/test": patch
"@axisparkjs/websocket": patch
"@axisparkjs/websocket-socketio": patch
"@axisparkjs/websocket-ws": patch
---

The OpenAPI document is now valid OpenAPI 3.1: `nullable` is documented as `type: [<type>, 'null']` (or `anyOf` with `null` for references), `exclusiveMinimum` and `exclusiveMaximum` are numbers (the `boolean` form is still accepted and converted), `required` only appears in the list of the object, `integer` properties are no longer documented as references, and the root `security: []` is gone. `@OpenApiProperty()` and `@OpenApiResponse()` no longer change the metadata of a parent class, and `generate()` returns the same document every time and keeps the custom property names. `Date` values get the `date-time` format, every `operationId` is unique, a route without `@OpenApiResponse()` documents its default success response (from `@HttpCode()` or the HTTP method), responses without a description get the name of the status code, and the routes grouped by version are no longer lost. The default YAML URL is `openapi.yaml` everywhere.
