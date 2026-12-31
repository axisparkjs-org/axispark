import { HealthEngine } from '@axisparkjs/core';
import { CacheProcessor, ExecutionEngine, RateLimitProcessor } from '@axisparkjs/engine';
import { HttpEngine } from '@axisparkjs/http';
import { Logger } from '@axisparkjs/logger';
import { SchedulerRunner } from '@axisparkjs/schedule';
import { context as otelContext, trace } from '@opentelemetry/api';
import { TestTelemetry } from '../../test/test-telemetry';
import { CacheTelemetry, ExecutionTelemetry, HttpTelemetry, JobTelemetry, RateLimitTelemetry, StoreTelemetry, TraceLogEnricher } from '../instrumentations';
import { TelemetryPlugin } from './telemetry-plugin';
import { TelemetryPluginOptionsFactory } from './telemetry-plugin-options-factory';

describe('TelemetryPlugin', () => {
    let otel: TestTelemetry;
    let plugin: TelemetryPlugin;
    let logger: { child: jest.Mock; info: jest.Mock };
    let injector: { get: jest.Mock };
    let healthEngine: { getLastResults: jest.Mock };
    let spies: Record<string, jest.SpyInstance>;
    const context = { config: { name: 'orders-api' } } as any;

    beforeEach(() => {
        otel = new TestTelemetry().register();
        logger = { child: jest.fn().mockReturnThis(), info: jest.fn().mockResolvedValue(undefined) };
        healthEngine = { getLastResults: jest.fn().mockReturnValue([]) };
        injector = { get: jest.fn().mockResolvedValue(healthEngine) };
        plugin = new TelemetryPlugin(logger as any, injector as any);
        spies = {
            execution: jest.spyOn(ExecutionEngine, 'registerInstrumentation'),
            http: jest.spyOn(HttpEngine, 'registerInstrumentation'),
            job: jest.spyOn(SchedulerRunner, 'registerInstrumentation'),
            rateLimit: jest.spyOn(RateLimitProcessor, 'registerInstrumentation'),
            cache: jest.spyOn(CacheProcessor, 'registerInstrumentation'),
            store: jest.spyOn(StoreTelemetry, 'register'),
            enricher: jest.spyOn(Logger, 'registerEnricher')
        };
    });

    afterEach(async () => {
        await plugin.onStop();
        jest.restoreAllMocks();
        await otel.shutdown();
    });

    const registered = (name: string) => spies[name].mock.calls[0]?.[0];

    it('should register every hook with the default options', async () => {
        await plugin.onRegister(context, TelemetryPluginOptionsFactory.create());

        expect(registered('execution')).toBeInstanceOf(ExecutionTelemetry);
        expect(registered('http')).toBeInstanceOf(HttpTelemetry);
        expect(registered('job')).toBeInstanceOf(JobTelemetry);
        expect(registered('rateLimit')).toBeInstanceOf(RateLimitTelemetry);
        expect(registered('cache')).toBeInstanceOf(CacheTelemetry);
        expect(registered('store')).toBeDefined();
        expect(registered('enricher')).toBeInstanceOf(Function);
        expect(injector.get).toHaveBeenCalledWith(HealthEngine);
        expect(logger.child).toHaveBeenCalledWith('TelemetryPlugin');
    });

    it('should register every hook without options', async () => {
        await plugin.onRegister(context);

        expect(registered('execution')).toBeInstanceOf(ExecutionTelemetry);
        expect(registered('enricher')).toBeInstanceOf(Function);
        expect(injector.get).toHaveBeenCalledWith(HealthEngine);
    });

    it('should use the name of the application as the instrumentation scope, or the serviceName', async () => {
        const getTracer = jest.spyOn(trace, 'getTracer');

        await plugin.onRegister(context);
        await plugin.onRegister(context, TelemetryPluginOptionsFactory.create({ serviceName: 'orders' }));

        expect(getTracer.mock.calls.map(([name]) => name)).toEqual(['orders-api', 'orders']);
    });

    it('should report the health checks', async () => {
        healthEngine.getLastResults.mockReturnValue([{ component: 'database', status: 'healthy' }]);

        await plugin.onRegister(context);

        expect((await otel.dataPoints('axispark.health.status')).map(({ value }) => value)).toEqual([1]);
    });

    it('should add the ids of the active span to the log entries', async () => {
        await plugin.onRegister(context);
        const enrich = registered('enricher') as TraceLogEnricher['enrich'];
        const span = otel.tracer().startSpan('request');

        expect(otelContext.with(trace.setSpan(otelContext.active(), span), enrich)).toEqual({
            trace_id: span.spanContext().traceId,
            span_id: span.spanContext().spanId
        });
    });

    it('should not register the metrics hooks, the store meter nor the health gauge when metrics are disabled', async () => {
        await plugin.onRegister(context, TelemetryPluginOptionsFactory.create({ metrics: false }));

        expect(registered('execution')).toBeInstanceOf(ExecutionTelemetry);
        expect(spies.rateLimit).not.toHaveBeenCalled();
        expect(spies.cache).not.toHaveBeenCalled();
        expect(spies.store).not.toHaveBeenCalled();
        expect(injector.get).not.toHaveBeenCalled();
    });

    it('should not correlate the logs when traces are disabled, unless logCorrelation is enabled', async () => {
        await plugin.onRegister(context, TelemetryPluginOptionsFactory.create({ traces: false }));
        expect(spies.enricher).not.toHaveBeenCalled();

        await plugin.onRegister(context, TelemetryPluginOptionsFactory.create({ traces: false, logCorrelation: true }));
        expect(spies.enricher).toHaveBeenCalledWith(expect.any(Function));
    });

    it('should not report the health checks when healthMetrics is disabled', async () => {
        await plugin.onRegister(context, TelemetryPluginOptionsFactory.create({ healthMetrics: false }));

        expect(injector.get).not.toHaveBeenCalled();
    });

    it('should register no hook when traces and metrics are disabled', async () => {
        await plugin.onRegister(context, TelemetryPluginOptionsFactory.create({ traces: false, metrics: false }));

        for (const spy of Object.values(spies)) expect(spy).not.toHaveBeenCalled();
    });

    it('should remove every hook when it stops', async () => {
        await plugin.onRegister(context);
        Object.values(spies).forEach((spy) => spy.mockClear());

        await plugin.onStop();

        for (const spy of Object.values(spies)) expect(spy).toHaveBeenCalledWith(undefined);
        await otel.dataPoints('axispark.health.status');
        expect(healthEngine.getLastResults).not.toHaveBeenCalled();
    });
});
