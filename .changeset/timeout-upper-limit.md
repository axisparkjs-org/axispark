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

`@Timeout()` and the default timeout of the plugins reject the times longer than 2147483647 ms (about 24.8 days), the limit of the timers of Node.js, with the new `InvalidTimeoutError`. Before, a longer time or `Infinity` expired after 1 ms. Use `@NoTimeout()` to disable the timeout. The default timeout of the plugins must also be greater than 0, like the one of `@Timeout()`.
