---
"@axisparkjs/cli": minor
"@axisparkjs/common": minor
"@axisparkjs/core": minor
"@axisparkjs/data": minor
"@axisparkjs/ddd": minor
"@axisparkjs/di": minor
"@axisparkjs/engine": minor
"@axisparkjs/grpc": minor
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

**gRPC transport.** New `@axisparkjs/grpc` package that exposes the classes decorated with `@GrpcService()` as gRPC services on `@grpc/grpc-js`. The protos are the contract: `@GrpcMethod()` binds a method to the proto method, whose kind (unary, server streaming, client streaming or bidirectional streaming) is read from the proto. Every call runs through the execution engine with its middlewares, guards, interceptors, filters, pipes, `@Signal()`, timeouts, rate limits and cache, and receives its values with `@GrpcRequest()`, `@GrpcStream()`, `@GrpcMetadata()`, `@GrpcCall()` and `GrpcContext()`. Streaming handlers return async generators, written with backpressure and closed when the client cancels the call. Errors always reach the client as a gRPC status: `GrpcError` subclasses, validation, security, timeout and HTTP errors are mapped, and unknown errors are masked as `INTERNAL`. The plugin serves the `grpc.health.v1.Health` service with the health checks of the application, and optionally the server reflection with `@grpc/reflection`. The `TelemetryPlugin` traces the calls with the `rpc.*` attributes.
