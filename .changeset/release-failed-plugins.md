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

The plugins that fail in `onRegister` or `onStart` run `onStop` when the application is destroyed, so they release what they opened before the error, such as the first connection of a `DataPlugin` whose second connection failed. The plugin stays in the `Error` state with its original error, and an error of this cleanup is only logged. `onStop` of the plugins of the framework, and `stop()` of the WebSocket adapters, work after a partial start. If your plugin has an `onStop`, check that it works when some properties are not assigned.
