import { ExecutionContext, ExecutionTransport } from '@axisparkjs/engine';
import { TestTelemetry } from '../../test/test-telemetry';
import { CacheTelemetry } from './cache-telemetry';
import { TelemetrySignals } from './telemetry-signals';

describe('CacheTelemetry', () => {
    class ProductController {}
    class HealthController {}
    let otel: TestTelemetry;

    beforeEach(() => {
        otel = new TestTelemetry().register();
    });

    afterEach(async () => {
        await otel.shutdown();
    });

    const context = (target: object = ProductController) =>
        ({ transport: ExecutionTransport.Http, target, propertyKey: 'find' }) as unknown as ExecutionContext;

    it('should count the requests of the cached handlers by outcome', async () => {
        const telemetry = new CacheTelemetry(new TelemetrySignals(undefined, otel.meter(), (ctx) => ctx.target === HealthController));

        telemetry.request(context(), 'miss');
        telemetry.request(context(), 'hit');
        telemetry.request(context(), 'hit');
        telemetry.request(context(HealthController), 'hit');

        const points = await otel.dataPoints('axispark.cache.requests');
        expect(points.map(({ attributes, value }) => ({ attributes, value }))).toEqual([
            { attributes: { 'axispark.transport': 'http', 'axispark.handler': 'ProductController.find', outcome: 'miss' }, value: 1 },
            { attributes: { 'axispark.transport': 'http', 'axispark.handler': 'ProductController.find', outcome: 'hit' }, value: 2 }
        ]);
    });

    it('should count nothing without a meter', () => {
        expect(() => new CacheTelemetry(new TelemetrySignals(undefined, undefined)).request(context(), 'hit')).not.toThrow();
    });
});
