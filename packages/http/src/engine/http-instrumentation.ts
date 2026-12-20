import type { ExecutionResult } from '@axisparkjs/engine';
import type { HttpContext } from '../types/http-context';

/**
 * The context of an HTTP request given to the `HttpInstrumentation`. When `wrap` is called, only `request`, `response` and `session` are
 * set. `next` fills the rest, such as `route`, the target and the property key of the handler, before it runs the execution.
 */
export type HttpInstrumentationContext = Pick<HttpContext, 'request' | 'response' | 'session'> & Partial<HttpContext>;

/**
 * A hook that observes every HTTP request handled by the `HttpEngine`. Register it with `HttpEngine.registerInstrumentation()`. The
 * `TelemetryPlugin` of `@axisparkjs/telemetry` implements it with OpenTelemetry.
 *
 * It wraps the whole request, not only the execution: it starts before the host and version matching, so the trace context of the request
 * can be extracted first, and it ends after the `500` that the `HttpEngine` answers when sending the response fails, so that response is
 * observed too. The status code of the response is `context.response.statusCode` when `next` resolves.
 */
export interface HttpInstrumentation {
    /**
     * Runs the request. It must call `next` once and wait for it.
     * @param context The context of the request. `next` fills it with the chosen route and the handler before it runs the execution.
     * @param next Runs the request. It resolves with the result of the execution, which is `error` (or `aborted` when the client
     * disconnected) when sending the response fails. It rejects when the request fails before the execution, such as an error of the host
     * or version matching. The error is thrown by `HttpEngine.execute()` also when the hook does not propagate it.
     */
    wrap(context: HttpInstrumentationContext, next: () => Promise<ExecutionResult>): Promise<void>;
}
