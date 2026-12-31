import { ExecutionContext, ExecutionTransport } from '@axisparkjs/engine';
import { TestTelemetry } from '../../test/test-telemetry';
import { RateLimitTelemetry } from './rate-limit-telemetry';
import { TelemetrySignals } from './telemetry-signals';

describe('RateLimitTelemetry', () => {
    class LoginController {}
    class HealthController {}
    let otel: TestTelemetry;

    beforeEach(() => {
        otel = new TestTelemetry().register();
    });

    afterEach(async () => {
        await otel.shutdown();
    });

    const context = (transport: ExecutionTransport, target: object = LoginController) =>
        ({ transport, target, propertyKey: 'login' }) as unknown as ExecutionContext;

    it('should count the rejections of every transport by transport and handler', async () => {
        const telemetry = new RateLimitTelemetry(new TelemetrySignals(undefined, otel.meter(), (ctx) => ctx.target === HealthController));

        telemetry.rejected(context(ExecutionTransport.Http));
        telemetry.rejected(context(ExecutionTransport.Http));
        telemetry.rejected(context(ExecutionTransport.WebSocket));
        telemetry.rejected(context(ExecutionTransport.Http, HealthController));

        const points = await otel.dataPoints('axispark.rate_limit.rejections');
        expect(points.map(({ attributes, value }) => ({ attributes, value }))).toEqual([
            { attributes: { 'axispark.transport': 'http', 'axispark.handler': 'LoginController.login' }, value: 2 },
            { attributes: { 'axispark.transport': 'websocket', 'axispark.handler': 'LoginController.login' }, value: 1 }
        ]);
    });

    it('should count nothing without a meter', () => {
        expect(() => new RateLimitTelemetry(new TelemetrySignals(undefined, undefined)).rejected(context(ExecutionTransport.Http))).not.toThrow();
    });
});
