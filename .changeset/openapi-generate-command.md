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

**OpenAPI document without the server.** The new `axispark openapi` command of `@axisparkjs/cli` writes the OpenAPI document of an application without starting its server (`axispark openapi --entry src/app.ts --output openapi.json`), so CI can generate clients or compare the document with the committed one. The `OpenApiPlugin` has the new `outputFile` option, to write the document to a JSON or YAML file when the plugin is registered, and `transformDocument`, to change the document before it is served or written. New `OpenApiDocumentDefinition.writeToFile()` and `OPENAPI_DOCUMENT` injection token, bound to the generated document.
