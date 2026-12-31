---
"@axisparkjs/cli": patch
"@axisparkjs/common": patch
"@axisparkjs/core": patch
"@axisparkjs/data": patch
"@axisparkjs/ddd": patch
"@axisparkjs/di": patch
"@axisparkjs/engine": patch
"@axisparkjs/graphql": patch
"@axisparkjs/grpc": patch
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

The HTTP, WebSocket and MCP plugins hide the message of the unexpected errors from the clients, as gRPC and GraphQL do. **This changes the default behavior**: any error that was not created on purpose is answered with `Internal server error` instead of its original message, which could contain SQL, paths or credentials, and the original error is logged with its stack. `HttpError`, `WebSocketError`, `McpError`, the validation errors and the security errors keep their message, and so do the errors with a 4xx `status` in WebSocket and MCP. Set the new option `maskErrors: false` in each plugin to send the original messages as before.
