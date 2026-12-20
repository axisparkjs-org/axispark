import { HealthEngine, HealthStatus } from '@axisparkjs/core';
import { TestTelemetry } from '../../test/test-telemetry';
import { HealthTelemetry } from './health-telemetry';

describe('HealthTelemetry', () => {
    let otel: TestTelemetry;
    let healthEngine: { getLastResults: jest.Mock; checkAll: jest.Mock };

    beforeEach(() => {
        otel = new TestTelemetry().register();
        healthEngine = {
            getLastResults: jest.fn().mockReturnValue([
                { component: 'database', status: HealthStatus.Healthy, timestamp: '' },
                { component: 'queue', status: HealthStatus.Unhealthy, timestamp: '' },
                { component: 'cache', status: HealthStatus.Unknown, timestamp: '' }
            ]),
            checkAll: jest.fn()
        };
    });

    afterEach(async () => {
        await otel.shutdown();
    });

    it('should report the last result of each check, 1 when it is healthy and 0 otherwise, without running the checks', async () => {
        new HealthTelemetry(otel.meter(), healthEngine as unknown as HealthEngine);

        const points = await otel.dataPoints('axispark.health.status');

        expect(points.map(({ attributes, value }) => ({ attributes, value }))).toEqual([
            { attributes: { 'axispark.health.check': 'database' }, value: 1 },
            { attributes: { 'axispark.health.check': 'queue' }, value: 0 },
            { attributes: { 'axispark.health.check': 'cache' }, value: 0 }
        ]);
        expect(healthEngine.checkAll).not.toHaveBeenCalled();
    });

    it('should stop reporting when it is stopped', async () => {
        new HealthTelemetry(otel.meter(), healthEngine as unknown as HealthEngine).stop();

        await otel.dataPoints('axispark.health.status');

        expect(healthEngine.getLastResults).not.toHaveBeenCalled();
    });
});
