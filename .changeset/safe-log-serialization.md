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

A log entry is always written, whatever its metadata is. The circular references are written as `[Circular]`, the `BigInt` values as text, and a property whose getter or `toJSON()` throws as `[Error: <message>]`. Before, the whole entry was lost. Every formatter and `HttpTransport` use the new `LogSerializer`, which a custom formatter can use too.
