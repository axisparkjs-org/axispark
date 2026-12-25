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

**Native WebSocket adapter.** New `@axisparkjs/websocket-ws` package, an adapter of the WebSocket plugin for the standard protocol, based on `ws`: browsers, mobile apps and other services can connect without the Socket.IO client. The `@WebSocket()` classes work with both adapters, and only the options change: use `WsWebSocketPluginOptionsFactory`. The messages are JSON objects, `{ "event": "chat:send", "data": {}, "id": 1 }`, and the ones with an `id` are answered with `{ "event": "ack", "id": 1, "data": {} }`. The namespaces are paths (`<path>/chat`), the rooms are kept in memory, `connection.close(code, reason)` sends its code and reason, and a heartbeat closes the dead connections. New `maxPayload`, `heartbeatInterval` and `perMessageDeflate` options. New `compileTrustProxy()` and `resolveClientAddress()` in `@axisparkjs/websocket`, for the adapters that resolve the address of the client behind proxies. New `browser-chat` sample.
