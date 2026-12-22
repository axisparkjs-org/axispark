import { HealthCheck, HealthCheckResult, HealthIndicator, HealthStatus } from '@axisparkjs/core';

/** How many times the check has run, so a test can check that collecting the metrics never runs it. */
export const warehouseChecks = { count: 0 };

/**
 * Its last result is reported in the `axispark.health.status{axispark.health.check="warehouse-api"}` gauge. Collecting the metrics reads the
 * last result: the check runs when the health is checked, such as by `GET /api/health` or the probes of an orchestrator.
 */
@HealthCheck({ name: 'warehouse-api' })
export class WarehouseApiHealth extends HealthIndicator {
    async check(): Promise<HealthCheckResult> {
        warehouseChecks.count++;
        return { status: HealthStatus.Healthy };
    }
}
