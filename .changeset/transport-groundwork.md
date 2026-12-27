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

**Transport groundwork.** The execution plans are cached by transport: a method executed by two transports, such as a class that is an HTTP controller and a WebSocket gateway, gets a plan per transport, so it no longer reuses the guards, filters, interceptors, timeout and cache TTL of the first transport that ran it. `ExecutionTransport` has the new `Grpc` and `GraphQL` values, and `MetadataKeys` the gRPC and GraphQL keys, for the upcoming transports. The new `HttpServerMount` class of `@axisparkjs/http` mounts request and WebSocket upgrade listeners on a path of the server of the `HttpPlugin` (Express and Fastify) without breaking its routes; the MCP Streamable HTTP transport uses it, and `normalizeMcpPath()` is deprecated in favor of `HttpServerMount.normalizePath()`.
