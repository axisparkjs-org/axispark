import { AxiSparkCore } from '@axisparkjs/core';
import { LogEntry, Logger, LogLevel, LogTransport, SimpleFormatter } from '@axisparkjs/logger';
import { app } from '@axisparkjs/samples/watching-everything/src/app';
import { warehouseChecks } from '@axisparkjs/samples/watching-everything/src/warehouse-health';
import { SpanStatusCode } from '@opentelemetry/api';
import { TestTelemetry } from '../packages/telemetry/test/test-telemetry';
import { E2eTestFactory } from './support/e2e-test-factory';

/** Keeps the log entries, so the tests can read their metadata. */
class MemoryTransport extends LogTransport {
    public readonly entries: LogEntry[] = [];

    constructor() {
        super({ formatter: new SimpleFormatter(), minLevel: LogLevel.Info });
    }

    async write(entry: LogEntry): Promise<void> {
        this.entries.push(entry);
    }
}

const waitFor = async (condition: () => boolean, timeout = 3_000) => {
    const start = Date.now();
    while (!condition()) {
        if (Date.now() - start > timeout) throw new Error('Timed out');
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
};

describe('Watching Everything App', () => {
    let axiSparkCore: AxiSparkCore;
    let otel: TestTelemetry;
    const logs = new MemoryTransport();

    const url = (path: string) => `${E2eTestFactory.url}/api${path}`;
    const spans = (name: string) => otel.finishedSpans().filter((span) => span.name === name);
    const points = async (metric: string) => (await otel.dataPoints(metric)).map(({ attributes, value }) => ({ attributes, value }));

    beforeAll(async () => {
        // The SDK is registered before the application starts, like the instrumentation.ts of the sample.
        otel = new TestTelemetry().register();

        axiSparkCore = E2eTestFactory.create({ app, providers: [{ token: Logger, useValue: new Logger([logs]) }] });
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    afterAll(async () => {
        await axiSparkCore.destroy();
        await otel.shutdown();
    });

    beforeEach(() => {
        otel.spans.reset();
    });

    it('should create a span and record the duration of every request with the template of the route and the status code', async () => {
        expect((await fetch(url('/orders/1'))).status).toBe(200);

        const [span] = spans('GET /api/orders/:id');
        expect(span.attributes).toMatchObject({
            'axispark.transport': 'http',
            'axispark.handler': 'OrderController.find',
            'http.request.method': 'GET',
            'http.route': '/api/orders/:id',
            'http.response.status_code': 200,
            outcome: 'success'
        });
        expect(await points('http.server.request.duration')).toContainEqual({
            attributes: { 'http.request.method': 'GET', 'http.route': '/api/orders/:id', 'http.response.status_code': 200 },
            value: expect.objectContaining({ count: 1 })
        });
    });

    it('should continue the trace of the traceparent header of the request', async () => {
        const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';

        await fetch(url('/orders/2'), { headers: { traceparent: `00-${traceId}-00f067aa0ba902b7-01` } });

        const [span] = spans('GET /api/orders/:id');
        expect(span.spanContext().traceId).toBe(traceId);
        expect(span.parentSpanContext?.spanId).toBe('00f067aa0ba902b7');
    });

    it('should add the trace_id and the span_id of the request to its log entries', async () => {
        await fetch(url('/orders/1'));

        const [span] = spans('GET /api/orders/:id');
        const entry = logs.entries.find((item) => item.message === 'Order 1 found' && item.metadata?.span_id === span.spanContext().spanId);
        expect(entry?.metadata).toEqual({ trace_id: span.spanContext().traceId, span_id: span.spanContext().spanId });
    });

    it('should report a handled error without marking the span as an error', async () => {
        expect((await fetch(url('/orders/404'))).status).toBe(404);

        const [span] = spans('GET /api/orders/:id');
        expect(span.attributes).toMatchObject({ outcome: 'error', 'http.response.status_code': 404 });
        expect(span.status.code).toBe(SpanStatusCode.UNSET);
    });

    it('should report a timeout as an error', async () => {
        expect((await fetch(url('/orders/reports/slow'))).status).toBe(408);

        const [span] = spans('GET /api/orders/reports/slow');
        expect(span.attributes).toMatchObject({ outcome: 'timeout', 'error.type': 'RequestTimeoutError' });
        expect(span.status.code).toBe(SpanStatusCode.ERROR);
    });

    it('should report a client disconnection as aborted, without a status code', async () => {
        const controller = new AbortController();
        const request = fetch(url('/orders/reports/slow'), { signal: controller.signal }).catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 30));
        controller.abort();
        await request;

        await waitFor(() => spans('GET /api/orders/reports/slow').length > 0);
        const [span] = spans('GET /api/orders/reports/slow');
        expect(span.attributes.outcome).toBe('aborted');
        expect(span.attributes['http.response.status_code']).toBeUndefined();
        expect(span.status.code).toBe(SpanStatusCode.UNSET);
    });

    it('should report the 500 answered when sending the response fails', async () => {
        expect((await fetch(url('/orders/reports/export'))).status).toBe(500);

        const [span] = spans('GET /api/orders/reports/export');
        expect(span.attributes).toMatchObject({ outcome: 'error', 'http.response.status_code': 500 });
        expect(span.status.code).toBe(SpanStatusCode.ERROR);
    });

    it('should report the responses served from the cache', async () => {
        await fetch(url('/orders'));
        await fetch(url('/orders'));

        expect(spans('GET /api/orders').map((span) => span.attributes['axispark.cache.hit'])).toEqual([false, true]);
        expect(await points('axispark.cache.requests')).toEqual(
            expect.arrayContaining([
                { attributes: { 'axispark.transport': 'http', 'axispark.handler': 'OrderController.list', outcome: 'miss' }, value: 1 },
                { attributes: { 'axispark.transport': 'http', 'axispark.handler': 'OrderController.list', outcome: 'hit' }, value: 1 }
            ])
        );
    });

    it('should count the requests rejected by the rate limits', async () => {
        expect((await fetch(url('/orders/1/tracking'))).status).toBe(200);
        expect((await fetch(url('/orders/1/tracking'))).status).toBe(429);

        expect(await points('axispark.rate_limit.rejections')).toEqual([
            { attributes: { 'axispark.transport': 'http', 'axispark.handler': 'OrderController.tracking' }, value: 1 }
        ]);
    });

    it('should record the operations of the instrumented stores', async () => {
        const operations = (await points('axispark.store.operation.duration')).map(({ attributes }) => attributes);

        expect(operations).toEqual(
            expect.arrayContaining([
                { 'axispark.store.kind': 'rate-limit', 'axispark.store.operation': 'consume' },
                { 'axispark.store.kind': 'cache', 'axispark.store.operation': 'get' }
            ])
        );
    });

    it('should start a new trace for each occurrence of a job', async () => {
        await waitFor(() => spans('job syncInventory').length > 0);

        const [span] = spans('job syncInventory');
        expect(span.parentSpanContext).toBeUndefined();
        expect(span.attributes).toMatchObject({
            'axispark.job.name': 'syncInventory',
            'axispark.job.type': 'interval',
            'axispark.job.exclusive_mode': 'once-per-occurrence',
            outcome: 'executed'
        });
        const entry = logs.entries.find((item) => item.message === 'Inventory synchronized' && item.metadata?.trace_id === span.spanContext().traceId);
        expect(entry).toBeDefined();
    });

    it('should report the last result of the health checks without running them, and ignore the health endpoint', async () => {
        expect((await fetch(url('/health'))).status).toBe(200);
        const checks = warehouseChecks.count;

        expect(await points('axispark.health.status')).toEqual([{ attributes: { 'axispark.health.check': 'warehouse-api' }, value: 1 }]);
        expect(await points('axispark.health.status')).toHaveLength(1);
        expect(warehouseChecks.count).toBe(checks);
        expect(otel.finishedSpans().filter((span) => String(span.attributes['axispark.handler']).startsWith('HealthController'))).toEqual([]);
    });
});
