import { context, trace } from '@opentelemetry/api';
import { TestTelemetry } from '../../test/test-telemetry';
import { TraceLogEnricher } from './trace-log-enricher';

describe('TraceLogEnricher', () => {
    let otel: TestTelemetry;

    beforeEach(() => {
        otel = new TestTelemetry().register();
    });

    afterEach(async () => {
        await otel.shutdown();
    });

    it('should return the ids of the active span', () => {
        const span = otel.tracer().startSpan('request');

        const metadata = context.with(trace.setSpan(context.active(), span), () => new TraceLogEnricher().enrich());

        expect(metadata).toEqual({ trace_id: span.spanContext().traceId, span_id: span.spanContext().spanId });
    });

    it('should return undefined without an active span or with an invalid one', () => {
        const enricher = new TraceLogEnricher();

        expect(enricher.enrich()).toBeUndefined();
        expect(
            context.with(trace.setSpan(context.active(), trace.wrapSpanContext({ traceId: '0', spanId: '0', traceFlags: 0 })), enricher.enrich)
        ).toBeUndefined();
    });
});
