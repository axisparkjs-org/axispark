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
---

**Metrics and traces with OpenTelemetry.** New `@axisparkjs/telemetry` package with the `TelemetryPlugin`, which instruments the framework with the OpenTelemetry API: spans and duration histograms for the handlers of every transport (`<METHOD> <route>` for HTTP, with the trace context of the `traceparent` header, the registered event for WebSocket and `<capability> <name>` for MCP), the occurrences of the scheduled jobs, the rate limit rejections, the cache hits and misses, the operations of the stores instrumented with `StoreTelemetry.instrument()` and the last result of the health checks, and the `trace_id` and `span_id` of the active span in the log entries. The application configures the SDK and the exporters. The framework packages do not depend on OpenTelemetry: they expose instrumentation hooks, which run nothing when no hook is registered. New `ExecutionEngine.registerInstrumentation()`, and `execute()` resolves with the `ExecutionResult` of the execution (`success`, `error`, `timeout` or `aborted`, and whether it came from the cache), in `@axisparkjs/engine`, with `RateLimitProcessor.registerInstrumentation()` and `CacheProcessor.registerInstrumentation()`. New `HttpEngine.registerInstrumentation()`, `HttpContext.route` and `HttpResponse.statusCode` in `@axisparkjs/http` and both adapters. New `WebSocketContext.definition`. New `SchedulerRunner.registerInstrumentation()` in `@axisparkjs/schedule`. New `Logger.registerEnricher()` in `@axisparkjs/logger`. New `HealthEngine.getLastResults()` in `@axisparkjs/core`. New `InstrumentationRunner` in `@axisparkjs/common`. New `watching-everything` sample with an OpenTelemetry Collector, Prometheus and Jaeger.
