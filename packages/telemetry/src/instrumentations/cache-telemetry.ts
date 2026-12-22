import { CacheInstrumentation, CacheOutcome, ExecutionContext } from '@axisparkjs/engine';
import { Counter } from '@opentelemetry/api';
import { TelemetryAttributes as A, TelemetryMetrics } from '../semantics';
import { TelemetrySignals } from './telemetry-signals';

/** Counts the requests of the handlers cached with `@Cache()` in the `axispark.cache.requests` counter, by `outcome` (`hit` or `miss`). */
export class CacheTelemetry implements CacheInstrumentation {
    private readonly requests?: Counter;

    constructor(private readonly signals: TelemetrySignals) {
        this.requests = signals.meter?.createCounter(TelemetryMetrics.CACHE_REQUESTS, {
            description: 'The requests of the cached handlers, by outcome: hit or miss.'
        });
    }

    public request(context: ExecutionContext, outcome: CacheOutcome): void {
        if (!this.requests || this.signals.ignores(context)) return;
        this.requests.add(1, { [A.TRANSPORT]: context.transport, [A.HANDLER]: TelemetrySignals.handlerOf(context), [A.OUTCOME]: outcome });
    }
}
