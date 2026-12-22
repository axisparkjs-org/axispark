import { Span } from '@opentelemetry/api';

/** What the HTTP instrumentation and the execution instrumentation share about an HTTP request. */
export interface HttpRequestState {
    /** When the request started, as a `performance.now()` value, for the duration histogram. */
    readonly start: number;
    /** When the request started, for the start time of the span, which is created when the route is known. */
    readonly startTime: Date;
    /** The span of the request, created by the execution instrumentation and ended by the HTTP instrumentation. */
    span?: Span;
}

/**
 * Keeps the state of each HTTP request between the `HttpTelemetry`, which wraps the whole request, and the `ExecutionTelemetry`, which
 * wraps its execution, by the context of the request. The span is created by the execution instrumentation, when the route and the
 * handler are known and the `ignore` option can be checked, with the start time of the request, and it is ended by the HTTP
 * instrumentation, after the `500` that the `HttpEngine` answers when sending the response fails.
 */
export class HttpRequestStates {
    private readonly states = new WeakMap<object, HttpRequestState>();

    public start(context: object): HttpRequestState {
        const state: HttpRequestState = { start: performance.now(), startTime: new Date() };
        this.states.set(context, state);
        return state;
    }

    public get(context: object): HttpRequestState | undefined {
        return this.states.get(context);
    }

    public end(context: object): void {
        this.states.delete(context);
    }
}
