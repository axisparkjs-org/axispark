import { AxiSparkFactory } from '@axisparkjs/core';
import { HealthController, HttpPlugin } from '@axisparkjs/http';
import { HttpPluginOptionsFactory } from '@axisparkjs/http-express';
import { ConsoleTransport, JsonFormatter, LogLevel } from '@axisparkjs/logger';
import { SchedulePlugin, SchedulePluginOptionsFactory } from '@axisparkjs/schedule';
import { MemoryStore } from '@axisparkjs/store';
import { StoreTelemetry, TelemetryPlugin, TelemetryPluginOptionsFactory } from '@axisparkjs/telemetry';

export const app = AxiSparkFactory.create({
    name: 'Watching Everything',
    basePath: __dirname,
    // The JSON entries include the trace_id and the span_id of the request or the job that writes them.
    logTransports: [new ConsoleTransport({ minLevel: LogLevel.Info, formatter: new JsonFormatter() })]
});

// The TelemetryPlugin only uses the OpenTelemetry API: the SDK is started by instrumentation.bootstrap.ts before the application is created.
app.use(
    TelemetryPlugin,
    TelemetryPluginOptionsFactory.create({
        serviceName: 'watching-everything',
        // The probes of the orchestrator would fill the traces and the metrics.
        ignore: (context) => context.target === HealthController
    })
);
app.use(
    HttpPlugin,
    HttpPluginOptionsFactory.create({
        port: 3000,
        basePath: '/api',
        healthChecks: true,
        timeout: true,
        timeoutOptions: { time: 5_000 },
        rateLimit: true,
        // StoreTelemetry records the duration of each operation of the stores.
        rateLimitOptions: { ttl: 60_000, limit: 100, store: StoreTelemetry.instrument(MemoryStore()) },
        cacheOptions: { ttl: 60_000, store: StoreTelemetry.instrument(MemoryStore()) }
    })
);
app.use(SchedulePlugin, SchedulePluginOptionsFactory.create({ lockStore: StoreTelemetry.instrument(MemoryStore()) }));
