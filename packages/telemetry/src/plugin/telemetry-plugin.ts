import { AxiSparkContext, HealthEngine, Plugin } from '@axisparkjs/core';
import { Injectable, Injector } from '@axisparkjs/di';
import { CacheProcessor, ExecutionEngine, RateLimitProcessor } from '@axisparkjs/engine';
import { HttpEngine } from '@axisparkjs/http';
import { Logger } from '@axisparkjs/logger';
import { SchedulerRunner } from '@axisparkjs/schedule';
import { metrics, trace } from '@opentelemetry/api';
import {
    CacheTelemetry,
    ExecutionTelemetry,
    HealthTelemetry,
    HttpRequestStates,
    HttpTelemetry,
    JobTelemetry,
    RateLimitTelemetry,
    StoreTelemetry,
    TelemetrySignals,
    TraceLogEnricher
} from '../instrumentations';
import { TelemetryPluginOptions } from './telemetry-plugin-options';

/**
 * A plugin that instruments the framework with OpenTelemetry: traces and metrics for the handlers of every transport (HTTP, WebSocket,
 * MCP), the scheduled jobs, the rate limits, the response cache, the stores instrumented with `StoreTelemetry.instrument()` and the health
 * checks, and the `trace_id` and `span_id` of the active span in the log entries.
 *
 * It registers the instrumentation hooks of the framework when it is registered, and removes them when it stops. It uses the global
 * tracer and meter providers of the OpenTelemetry API, so it does not configure the SDK nor the exporters: the application does it with
 * the official packages (such as `@opentelemetry/sdk-node`) before the application is created. Without an SDK, the API is a no-op.
 */
@Injectable()
export class TelemetryPlugin extends Plugin {
    declare protected options?: TelemetryPluginOptions;
    private health?: HealthTelemetry;

    constructor(
        private logger: Logger,
        private readonly injector: Injector
    ) {
        super();
    }

    async onRegister(context: AxiSparkContext, options?: TelemetryPluginOptions): Promise<void> {
        this.options = options;
        this.logger = this.logger.child('TelemetryPlugin');

        const tracesEnabled = options?.traces ?? true;
        const metricsEnabled = options?.metrics ?? true;
        const scope = options?.serviceName ?? (context.config.name as string);
        const signals = new TelemetrySignals(
            tracesEnabled ? trace.getTracer(scope) : undefined,
            metricsEnabled ? metrics.getMeter(scope) : undefined,
            options?.ignore
        );

        if (tracesEnabled || metricsEnabled) {
            const httpRequests = new HttpRequestStates();
            ExecutionEngine.registerInstrumentation(new ExecutionTelemetry(signals, httpRequests));
            HttpEngine.registerInstrumentation(new HttpTelemetry(signals, httpRequests));
            SchedulerRunner.registerInstrumentation(new JobTelemetry(signals));
        }

        if (signals.meter) {
            RateLimitProcessor.registerInstrumentation(new RateLimitTelemetry(signals));
            CacheProcessor.registerInstrumentation(new CacheTelemetry(signals));
            StoreTelemetry.register(signals.meter);
            if (options?.healthMetrics ?? true) this.health = new HealthTelemetry(signals.meter, await this.injector.get(HealthEngine));
        }

        if (options?.logCorrelation ?? tracesEnabled) Logger.registerEnricher(new TraceLogEnricher().enrich);

        await this.logger.info(`Plugin registered (traces: ${tracesEnabled}, metrics: ${metricsEnabled})`);
    }

    async onStop(): Promise<void> {
        ExecutionEngine.registerInstrumentation(undefined);
        HttpEngine.registerInstrumentation(undefined);
        SchedulerRunner.registerInstrumentation(undefined);
        RateLimitProcessor.registerInstrumentation(undefined);
        CacheProcessor.registerInstrumentation(undefined);
        StoreTelemetry.register(undefined);
        Logger.registerEnricher(undefined);
        this.health?.stop();
        this.health = undefined;
        await this.logger.info('Plugin stopped');
    }
}
