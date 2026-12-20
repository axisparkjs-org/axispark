import { ExecutionContext, ExecutionResult, ExecutionTimeoutError, ExecutionTransport } from '@axisparkjs/engine';
import { HttpInstrumentationContext } from '@axisparkjs/http';
import { SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import { TestTelemetry } from '../../test/test-telemetry';
import { ExecutionTelemetry } from './execution-telemetry';
import { HttpRequestStates } from './http-request-states';
import { HttpTelemetry } from './http-telemetry';
import { TelemetrySignals } from './telemetry-signals';

describe('HttpTelemetry and ExecutionTelemetry for HTTP', () => {
    class ProductController {}
    class HealthController {}
    let otel: TestTelemetry;
    let http: HttpTelemetry;
    let execution: ExecutionTelemetry;

    const create = (signals: TelemetrySignals) => {
        const requests = new HttpRequestStates();
        http = new HttpTelemetry(signals, requests);
        execution = new ExecutionTelemetry(signals, requests);
    };

    beforeEach(() => {
        otel = new TestTelemetry().register();
        create(new TelemetrySignals(otel.tracer(), otel.meter(), (context) => context.target === HealthController));
    });

    afterEach(async () => {
        await otel.shutdown();
    });

    const requestOf = (headers: Record<string, string> = {}): HttpInstrumentationContext => ({
        request: { method: 'get', path: '/products/42', headers } as any,
        response: { statusCode: 200 } as any,
        session: undefined
    });

    /**
     * Fills the context like the `HttpEngine`, runs the execution through the `ExecutionTelemetry` and answers with the status code. An error
     * is a failure while sending the response, so the `HttpEngine` resolves with an error result.
     */
    const dispatch =
        (context: HttpInstrumentationContext, result: ExecutionResult | Error, options: { target?: object; statusCode?: number } = {}) =>
        async (): Promise<ExecutionResult> => {
            Object.assign(context, {
                target: options.target ?? ProductController,
                propertyKey: 'find',
                transport: ExecutionTransport.Http,
                route: { httpMethod: 'GET', path: '/products/:id' }
            });
            const run = execution.wrap(context as ExecutionContext, async () => {
                if (result instanceof Error) throw result;
                return result;
            });
            if (result instanceof Error) await expect(run).rejects.toBe(result);
            else await run;

            (context.response as { statusCode: number }).statusCode = options.statusCode ?? 200;
            return result instanceof Error ? { outcome: 'error', error: result, cacheHit: false } : result;
        };

    it('should create a server span named with the method and the template of the route', async () => {
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'success', cacheHit: false }));

        const [span] = otel.finishedSpans();
        expect(span.name).toBe('GET /products/:id');
        expect(span.kind).toBe(SpanKind.SERVER);
        expect(span.attributes).toMatchObject({
            'axispark.transport': 'http',
            'axispark.handler': 'ProductController.find',
            'http.request.method': 'GET',
            'http.route': '/products/:id',
            'http.response.status_code': 200,
            outcome: 'success',
            'axispark.cache.hit': false
        });
        expect(span.status.code).toBe(SpanStatusCode.UNSET);
    });

    it('should record the request and the execution duration histograms', async () => {
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'success', cacheHit: true }));

        expect(await otel.dataPoints('http.server.request.duration')).toEqual([
            expect.objectContaining({
                attributes: { 'http.request.method': 'GET', 'http.route': '/products/:id', 'http.response.status_code': 200 },
                value: expect.objectContaining({ count: 1 })
            })
        ]);
        expect(await otel.dataPoints('axispark.execution.duration')).toEqual([
            expect.objectContaining({
                attributes: { 'axispark.transport': 'http', 'axispark.handler': 'ProductController.find', outcome: 'success', 'axispark.cache.hit': true }
            })
        ]);
    });

    it('should continue the trace of the traceparent header of the request', async () => {
        const traceId = '0af7651916cd43dd8448eb211c80319c';
        const context = requestOf({ traceparent: `00-${traceId}-b7ad6b7169203331-01` });

        await http.wrap(context, dispatch(context, { outcome: 'success', cacheHit: false }));

        const [span] = otel.finishedSpans();
        expect(span.spanContext().traceId).toBe(traceId);
        expect(span.parentSpanContext?.spanId).toBe('b7ad6b7169203331');
    });

    it('should run the handler inside the span of the request', async () => {
        const context = requestOf();
        let active: string | undefined;

        await http.wrap(context, async () => {
            Object.assign(context, {
                target: ProductController,
                propertyKey: 'find',
                transport: ExecutionTransport.Http,
                route: { httpMethod: 'GET', path: '/p' }
            });
            let result!: ExecutionResult;
            await execution.wrap(context as ExecutionContext, async () => {
                active = trace.getActiveSpan()?.spanContext().spanId;
                result = { outcome: 'success', cacheHit: false };
                return result;
            });
            return result;
        });

        expect(active).toBe(otel.finishedSpans()[0].spanContext().spanId);
    });

    it('should not mark the 4xx responses as errors', async () => {
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'error', error: new Error('Not found'), cacheHit: false }, { statusCode: 404 }));

        const [span] = otel.finishedSpans();
        expect(span.status.code).toBe(SpanStatusCode.UNSET);
        expect(span.attributes['error.type']).toBeUndefined();
        expect(span.attributes['http.response.status_code']).toBe(404);
        expect(span.attributes.outcome).toBe('error');
    });

    it('should mark the 5xx responses as errors with the type of the error', async () => {
        class DatabaseError extends Error {}
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'error', error: new DatabaseError('down'), cacheHit: false }, { statusCode: 500 }));

        const [span] = otel.finishedSpans();
        expect(span.status).toEqual({ code: SpanStatusCode.ERROR, message: 'down' });
        expect(span.attributes['error.type']).toBe('DatabaseError');
        expect(span.events.map((event) => event.name)).toEqual(['exception']);
        expect((await otel.dataPoints('http.server.request.duration'))[0].attributes['error.type']).toBe('DatabaseError');
    });

    it('should use the status code as the type of the error of a 5xx response without error', async () => {
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'success', cacheHit: false }, { statusCode: 503 }));

        expect(otel.finishedSpans()[0].attributes['error.type']).toBe('503');
    });

    it('should mark the timeouts as errors', async () => {
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'timeout', error: new ExecutionTimeoutError(10, 'http'), cacheHit: false }, { statusCode: 408 }));

        const [span] = otel.finishedSpans();
        expect(span.status.code).toBe(SpanStatusCode.ERROR);
        expect(span.attributes['error.type']).toBe('ExecutionTimeoutError');
        expect(span.attributes.outcome).toBe('timeout');
    });

    it('should record the aborted requests without status code and without error', async () => {
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'aborted', error: new Error('aborted'), cacheHit: false }));

        const [span] = otel.finishedSpans();
        expect(span.status.code).toBe(SpanStatusCode.UNSET);
        expect(span.attributes['http.response.status_code']).toBeUndefined();
        expect(span.attributes.outcome).toBe('aborted');
        expect((await otel.dataPoints('http.server.request.duration'))[0].attributes).toEqual({ 'http.request.method': 'GET', 'http.route': '/products/:id' });
    });

    it('should record the 500 answered when sending the response fails', async () => {
        const error = new Error('stream failed');
        const context = requestOf();

        await http.wrap(context, dispatch(context, error, { statusCode: 500 }));

        const [span] = otel.finishedSpans();
        expect(span.attributes['http.response.status_code']).toBe(500);
        expect(span.attributes.outcome).toBe('error');
        expect(span.status.code).toBe(SpanStatusCode.ERROR);
        expect(await otel.dataPoints('axispark.execution.duration')).toEqual([
            expect.objectContaining({ attributes: expect.objectContaining({ outcome: 'error' }) })
        ]);
    });

    it('should record the requests that fail before the execution and rethrow their error', async () => {
        const error = new Error('host failed');
        const context = requestOf();

        await expect(
            http.wrap(context, async () => {
                throw error;
            })
        ).rejects.toBe(error);

        expect(otel.finishedSpans()).toEqual([]);
        expect((await otel.dataPoints('http.server.request.duration'))[0].attributes).toEqual({ 'http.request.method': 'GET', 'error.type': 'Error' });
    });

    it('should not record the ignored handlers', async () => {
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'success', cacheHit: false }, { target: HealthController }));

        expect(otel.finishedSpans()).toEqual([]);
        expect(await otel.dataPoints('http.server.request.duration')).toEqual([]);
        expect(await otel.dataPoints('axispark.execution.duration')).toEqual([]);
    });

    it('should record the metrics without spans when traces are disabled', async () => {
        create(new TelemetrySignals(undefined, otel.meter()));
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'success', cacheHit: false }));

        expect(otel.finishedSpans()).toEqual([]);
        expect(await otel.dataPoints('http.server.request.duration')).toHaveLength(1);
    });

    it('should create the spans without metrics when metrics are disabled', async () => {
        create(new TelemetrySignals(otel.tracer(), undefined));
        const context = requestOf();

        await http.wrap(context, dispatch(context, { outcome: 'success', cacheHit: false }));

        expect(otel.finishedSpans()).toHaveLength(1);
        expect(await otel.dataPoints('http.server.request.duration')).toEqual([]);
    });
});
