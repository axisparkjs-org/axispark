import { RateLimitDecision } from '@axisparkjs/store';
import type { ExecutionContext } from '../execution/execution-context';

/**
 * A hook that observes the requests rejected by the rate limits of every transport (`RateLimitGuard` for HTTP, `WsRateLimitGuard` for
 * WebSocket). Register it with `RateLimitProcessor.registerInstrumentation()`. The `TelemetryPlugin` of `@axisparkjs/telemetry` implements
 * it with OpenTelemetry.
 */
export interface RateLimitInstrumentation {
    /**
     * Called when the rate limit rejects a request (`decision.allowed` is `false`). It must not throw, and it is not awaited.
     * @param context The execution context of the request, with the transport and the handler.
     * @param decision The decision of the store.
     */
    rejected(context: ExecutionContext, decision: RateLimitDecision): void;
}
