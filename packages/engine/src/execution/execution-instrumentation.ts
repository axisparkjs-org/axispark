import type { ExecutionContext } from './execution-context';

/**
 * How an execution ended:
 * - `success`: the handler (or the cache) returned a result and no error was raised.
 * - `error`: the handler or a step failed, whether a catch step handled the error or not.
 * - `timeout`: the execution was aborted with an `ExecutionTimeoutError` because it exceeded its timeout.
 * - `aborted`: the client stopped waiting and the handler failed because of the abort, so the catch steps were skipped.
 */
export type ExecutionOutcome = 'success' | 'error' | 'timeout' | 'aborted';

/**
 * The result of an execution of the `ExecutionEngine`, returned by `execute()` and given to the `ExecutionInstrumentation`.
 */
export interface ExecutionResult {
    /** How the execution ended. */
    outcome: ExecutionOutcome;
    /** The error of the execution, also when a catch step handled it (`context.error`). */
    error?: Error;
    /** Whether the result came from the cache and the handler was not invoked. */
    cacheHit: boolean;
}

/**
 * A hook that observes every execution of the `ExecutionEngine`: the handlers of every transport (HTTP, WebSocket, MCP…). Register it with
 * `ExecutionEngine.registerInstrumentation()`. The `TelemetryPlugin` of `@axisparkjs/telemetry` implements it with OpenTelemetry.
 *
 * The hook wraps the execution instead of being notified when it starts and ends, so it can run the execution inside its own context,
 * and the work started by the handler (such as the spans of the database queries) belongs to the execution.
 */
export interface ExecutionInstrumentation {
    /**
     * Runs the execution. It must call `next` once and wait for it.
     * @param context The execution context, with the target and the property key of the handler.
     * @param next Runs the execution. It resolves with the result of the execution when it ends, and rejects when the execution fails
     * outside the handler and its steps, such as an after step that throws or a response that can not be sent. The error is thrown by
     * `ExecutionEngine.execute()` also when the hook does not propagate it.
     */
    wrap(context: ExecutionContext, next: () => Promise<ExecutionResult>): Promise<void>;
}
