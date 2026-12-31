import { randomUUID } from 'node:crypto';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { NodeSDK } from '@opentelemetry/sdk-node';

/**
 * Starts the OpenTelemetry SDK before the application is created, so the `TelemetryPlugin` finds the tracer and the meter providers.
 * The traces and the metrics are sent with OTLP to the OpenTelemetry Collector of the `docker-compose.yml` of the sample.
 *
 * `service.instance.id` tells which instance of the application ran each request and each job. The `TelemetryPlugin` does not set it.
 */
export const sdk = new NodeSDK({
    resource: resourceFromAttributes({ 'service.name': 'watching-everything', 'service.instance.id': process.env.HOSTNAME ?? randomUUID() }),
    traceExporter: new OTLPTraceExporter({ url: 'http://localhost:4318/v1/traces' }),
    metricReaders: [
        new PeriodicExportingMetricReader({
            exporter: new OTLPMetricExporter({ url: 'http://localhost:4318/v1/metrics' }),
            exportIntervalMillis: 5_000
        })
    ]
});

sdk.start();
