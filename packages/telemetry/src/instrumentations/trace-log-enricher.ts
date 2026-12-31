import { LogMetadata } from '@axisparkjs/logger';
import { isSpanContextValid, trace } from '@opentelemetry/api';

/**
 * Adds the `trace_id` and the `span_id` of the active span to the metadata of the log entries, so the logs written during a request or a
 * job can be found from its trace. The `TelemetryPlugin` registers it with `Logger.registerEnricher()`.
 */
export class TraceLogEnricher {
    /** Returns the ids of the active span, or undefined when there is none or it is not valid (no SDK registered). */
    public readonly enrich = (): LogMetadata | undefined => {
        const spanContext = trace.getActiveSpan()?.spanContext();
        if (!spanContext || !isSpanContextValid(spanContext)) return undefined;
        return { trace_id: spanContext.traceId, span_id: spanContext.spanId };
    };
}
