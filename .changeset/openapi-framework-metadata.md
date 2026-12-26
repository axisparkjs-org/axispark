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

**OpenAPI from the framework metadata.** The OpenAPI document now describes what the other decorators imply: the success response of `@HttpCode()` (or the default status code of the method), a `429` response with the `Retry-After` header for the rate limited routes, a `408` response for the routes with a timeout, the `Vary` header of the cached routes with `@CacheVary()`, and a `multipart/form-data` request body for the routes with `@UploadedFile()` / `@UploadedFiles()`, whose other fields come from the `@Body()` class. Every version of a versioned route is documented: one path per version for URI versioning, and a version parameter for header and media type versioning. A response declared with `@OpenApiResponse()` is never replaced, and the new `frameworkResponses: false` option disables all of it.
