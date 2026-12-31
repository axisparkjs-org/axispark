import { ExecutionContext, ExecutionResult } from '@axisparkjs/engine';
import { HttpInstrumentation, HttpInstrumentationContext } from '@axisparkjs/http';
import { Attributes, context as otelContext, Histogram, propagation, SpanStatusCode, TextMapGetter } from '@opentelemetry/api';
import { TelemetryAttributes as A, TelemetryMetrics } from '../semantics';
import { HttpRequestState, HttpRequestStates } from './http-request-states';
import { TelemetrySignals } from './telemetry-signals';

type Headers = Readonly<Record<string, string | string[] | undefined>>;

/** Reads the headers of the request for the propagator, such as `traceparent` and `tracestate`. */
const headersGetter: TextMapGetter<Headers> = {
    keys: (carrier) => Object.keys(carrier ?? {}),
    get: (carrier, key) => carrier?.[key.toLowerCase()]
};

/**
 * Observes every HTTP request of the `HttpEngine`:
 * - It extracts the trace context of the request (`traceparent` / `tracestate`) with the configured propagator before the host and version
 *   matching, and runs the request inside it, so the span of the request continues the trace of the caller.
 * - It records the `http.server.request.duration` histogram with the template of the route and the status code, including the `500`
 *   answered by the `HttpEngine` when sending the response fails.
 * - It ends the span created by the `ExecutionTelemetry`. Only `5xx` responses and timeouts mark it as an error: the `4xx` responses are
 *   expected, and the aborted requests (the client disconnected) are not errors, and have no meaningful status code.
 */
export class HttpTelemetry implements HttpInstrumentation {
    private readonly duration?: Histogram;

    constructor(
        private readonly signals: TelemetrySignals,
        private readonly requests: HttpRequestStates
    ) {
        this.duration = signals.meter?.createHistogram(TelemetryMetrics.HTTP_SERVER_REQUEST_DURATION, {
            description: 'The duration of the HTTP server requests.',
            unit: 's'
        });
    }

    public async wrap(context: HttpInstrumentationContext, next: () => Promise<ExecutionResult>): Promise<void> {
        const state = this.requests.start(context);
        const parent = propagation.extract(otelContext.active(), context.request.headers, headersGetter);

        let result: ExecutionResult;
        try {
            result = await otelContext.with(parent, next);
        } catch (error) {
            this.end(context, state, { outcome: 'error', error: error as Error, cacheHit: false });
            throw error;
        }
        this.end(context, state, result);
    }

    private end(context: HttpInstrumentationContext, state: HttpRequestState, result: ExecutionResult): void {
        this.requests.end(context);
        if (context.target && this.signals.ignores(context as ExecutionContext)) return;

        // Without a target, the request failed before the execution, so nothing was answered yet.
        const executed = context.target !== undefined;
        const aborted = result.outcome === 'aborted';
        const statusCode = aborted || !executed ? undefined : context.response.statusCode;
        const failed = !aborted && (!executed || (statusCode !== undefined && statusCode >= 500) || result.outcome === 'timeout');
        const errorType = failed ? (result.error ? TelemetrySignals.errorTypeOf(result.error) : String(statusCode)) : undefined;

        const attributes: Attributes = { [A.HTTP_REQUEST_METHOD]: (context.route?.httpMethod ?? context.request.method).toUpperCase() };
        if (context.route) attributes[A.HTTP_ROUTE] = context.route.path;
        if (statusCode !== undefined) attributes[A.HTTP_RESPONSE_STATUS_CODE] = statusCode;
        if (errorType) attributes[A.ERROR_TYPE] = errorType;
        this.duration?.record(TelemetrySignals.secondsSince(state.start), attributes);

        const span = state.span;
        if (!span) return;
        span.setAttributes({ ...attributes, [A.OUTCOME]: result.outcome });
        if (failed) {
            span.setStatus({ code: SpanStatusCode.ERROR, message: result.error?.message });
            if (result.error) span.recordException(result.error);
        }
        span.end();
    }
}
