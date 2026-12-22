import { HealthEngine, HealthStatus } from '@axisparkjs/core';
import { Meter, ObservableGauge, ObservableResult } from '@opentelemetry/api';
import { TelemetryAttributes as A, TelemetryMetrics } from '../semantics';

/**
 * Reports the last result of each health check in the `axispark.health.status` gauge: `1` when it is healthy and `0` otherwise. It reads
 * the results kept by the `HealthEngine`, so collecting the metrics never runs the checks: they are updated when the health is checked,
 * such as by the health endpoint or the probes of an orchestrator.
 */
export class HealthTelemetry {
    private readonly gauge: ObservableGauge;
    private readonly observe = (result: ObservableResult) => {
        for (const data of this.healthEngine.getLastResults()) {
            result.observe(data.status === HealthStatus.Healthy ? 1 : 0, { [A.HEALTH_CHECK]: data.component });
        }
    };

    constructor(
        meter: Meter,
        private readonly healthEngine: HealthEngine
    ) {
        this.gauge = meter.createObservableGauge(TelemetryMetrics.HEALTH_STATUS, {
            description: 'The last result of each health check: 1 (up) or 0 (down).'
        });
        this.gauge.addCallback(this.observe);
    }

    /** Stops reporting the results. */
    public stop(): void {
        this.gauge.removeCallback(this.observe);
    }
}
