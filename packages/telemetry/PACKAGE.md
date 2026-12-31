# `@axisparkjs/telemetry`

Metrics and traces for AxiSpark.js with [OpenTelemetry](https://opentelemetry.io/).

The complete guide is in the [Telemetry documentation](https://axisparkjs.com/docs/category/telemetry).

## What the package does

- Creates a span and records the duration of every handler of every transport: HTTP requests (`<METHOD> <route>`), WebSocket events and MCP tools, resources and prompts.
- Continues the trace of the incoming `traceparent` / `tracestate` headers of the HTTP requests.
- Adds the `trace_id` and `span_id` of the active span to the metadata of the log entries.
- Records the scheduled jobs (a new trace for each occurrence), the rate limit rejections, the cache hits and misses, the operations of the stores instrumented with `StoreTelemetry.instrument()` and the last result of the health checks.
- Does not configure the OpenTelemetry SDK nor the exporters: the application does it with the official packages, so it exports to Prometheus, an OpenTelemetry Collector, Grafana, Jaeger, Datadog…

## Install and register

```bash
npm install @axisparkjs/telemetry @opentelemetry/api @opentelemetry/sdk-node @opentelemetry/exporter-prometheus
```

Start the SDK before the application is created, for example in a file loaded with `node --import ./instrumentation.js`:

```ts title="instrumentation.ts"
import { NodeSDK } from '@opentelemetry/sdk-node';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';

new NodeSDK({ serviceName: 'orders-api', metricReaders: [new PrometheusExporter({ port: 9464 })] }).start();
```

```ts title="app.ts"
import { AxiSparkFactory } from '@axisparkjs/core';
import { TelemetryPlugin, TelemetryPluginOptionsFactory } from '@axisparkjs/telemetry';

const app = AxiSparkFactory.create({ name: 'orders-api', basePath: __dirname });

app.use(TelemetryPlugin, TelemetryPluginOptionsFactory.create({ serviceName: 'orders-api' }));
```

Without an SDK, the OpenTelemetry API is a no-op, and without the `TelemetryPlugin`, the framework runs nothing extra.

## Signals

| Signal             | Name                                                 | Attributes                                                                                                                                                                                                                            |
| ------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Span               | `<METHOD> <route>`, `<event>`, `<capability> <name>` | `axispark.transport`, `axispark.handler`, `outcome`, `axispark.cache.hit`, `http.request.method`, `http.route`, `http.response.status_code`, `axispark.websocket.event`, `axispark.mcp.capability`, `axispark.mcp.name`, `error.type` |
| Histogram          | `http.server.request.duration` (s)                   | `http.request.method`, `http.route`, `http.response.status_code`, `error.type`                                                                                                                                                        |
| Histogram          | `axispark.execution.duration` (s)                    | `axispark.transport`, `axispark.handler`, `outcome`, `axispark.cache.hit`                                                                                                                                                             |
| Counter            | `axispark.rate_limit.rejections`                     | `axispark.transport`, `axispark.handler`                                                                                                                                                                                              |
| Counter            | `axispark.cache.requests`                            | `axispark.transport`, `axispark.handler`, `outcome` (`hit`, `miss`)                                                                                                                                                                   |
| Span and histogram | `axispark.job.duration` (s)                          | `axispark.job.name`, `axispark.job.type`, `axispark.job.exclusive_mode`, `outcome`, `axispark.job.skip_reason`                                                                                                                        |
| Counter            | `axispark.job.executions`                            | `axispark.job.name`, `outcome`, `axispark.job.skip_reason`                                                                                                                                                                            |
| Counter            | `axispark.job.missed`                                | `axispark.job.name`                                                                                                                                                                                                                   |
| Counter            | `axispark.job.lock_lost`                             | `axispark.job.name`                                                                                                                                                                                                                   |
| Histogram          | `axispark.store.operation.duration` (s)              | `axispark.store.kind`, `axispark.store.operation`, `error.type`                                                                                                                                                                       |
| Gauge              | `axispark.health.status`                             | `axispark.health.check`, value `1` (up) / `0` (down)                                                                                                                                                                                  |
