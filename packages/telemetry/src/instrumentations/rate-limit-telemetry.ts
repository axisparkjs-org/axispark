import { ExecutionContext, RateLimitInstrumentation } from '@axisparkjs/engine';
import { Counter } from '@opentelemetry/api';
import { TelemetryAttributes as A, TelemetryMetrics } from '../semantics';
import { TelemetrySignals } from './telemetry-signals';

/** Counts the requests rejected by the rate limits of every transport in the `axispark.rate_limit.rejections` counter. */
export class RateLimitTelemetry implements RateLimitInstrumentation {
    private readonly rejections?: Counter;

    constructor(private readonly signals: TelemetrySignals) {
        this.rejections = signals.meter?.createCounter(TelemetryMetrics.RATE_LIMIT_REJECTIONS, {
            description: 'The requests rejected by the rate limits.'
        });
    }

    public rejected(context: ExecutionContext): void {
        if (!this.rejections || this.signals.ignores(context)) return;
        this.rejections.add(1, { [A.TRANSPORT]: context.transport, [A.HANDLER]: TelemetrySignals.handlerOf(context) });
    }
}
