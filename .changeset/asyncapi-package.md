---
"@axisparkjs/asyncapi": minor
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

**AsyncAPI documents.** The new `@axisparkjs/asyncapi` package generates an AsyncAPI 3.0 document from the WebSocket handlers. Each `@WebSocket()` namespace becomes a channel, and each `@WebSocketEvent()` handler a `receive` operation, with its acknowledgement as the reply. Describe the messages with `@AsyncApiMessage()`, the messages the application sends with `@AsyncApiSend()`, and the channels with `@AsyncApiChannel()`. The schemas come from the same `@OpenApiSchema()` and `@OpenApiProperty()` classes as the HTTP bodies. When the HTTP plugin is registered, the `AsyncApiPlugin` serves the document as `asyncapi.json` and `asyncapi.yaml`, and the `outputFile` option writes it to files.
