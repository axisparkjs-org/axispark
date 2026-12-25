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

**OpenAPI security.** The OpenAPI document describes how to authenticate. The new `securitySchemes` option of `OpenApiPluginOptionsFactory.create()` writes `components.securitySchemes`, and the routes protected with `@Secured()`, on the controller or the method, get the security requirements of the new `defaultSecurity` option (by default, any of the schemes) plus `401` and `403` responses (disable them with `securedResponses: false`; a response declared with `@OpenApiResponse()` is never replaced). The new `@OpenApiSecurity()` decorator sets other requirements for a controller or a route, for example OAuth scopes, and `@OpenApiSecurity([])` documents a secured route as public. Public routes get no `security` field, and the document no longer has a root `security: []`.
