import { PluginOptions } from '@axisparkjs/core';
import { ExecutionContext } from '@axisparkjs/engine';

/**
 * The options of the `TelemetryPlugin`. The plugin does not configure the OpenTelemetry SDK nor the exporters: the application does it with
 * the official packages (such as `@opentelemetry/sdk-node` and the exporter it needs) before the application starts.
 */
export interface TelemetryPluginOptions extends PluginOptions {
    /** The name of the instrumentation scope of the tracer and the meter. Defaults to the name of the application. */
    serviceName?: string;
    /** Whether the spans are created. Defaults to `true`. */
    traces?: boolean;
    /** Whether the metrics are recorded. Defaults to `true`. */
    metrics?: boolean;
    /** Adds `trace_id` and `span_id` to the metadata of the log entries. Defaults to `true` when traces are enabled. */
    logCorrelation?: boolean;
    /** Reports the last result of each health check in the `axispark.health.status` gauge. Defaults to `true` when metrics are enabled. */
    healthMetrics?: boolean;
    /**
     * Handlers excluded from the instrumentation, such as the health checks:
     * `ignore: (context) => context.target === HealthController`. Their executions, requests, rate limit rejections and cache requests are
     * not recorded.
     */
    ignore?: (context: ExecutionContext) => boolean;
}
