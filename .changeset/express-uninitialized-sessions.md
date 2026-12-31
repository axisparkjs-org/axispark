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

A request that does not write in the session does not create it. Before, the Express adapter wrote an empty `data` in every new session, so with `saveUninitialized: false` every visitor created a session in the store and received its cookie. `HttpSession.data` is created with the first `set()` in both adapters, and the Express adapter creates the session wrapper the first time it is read, as the Fastify one.
