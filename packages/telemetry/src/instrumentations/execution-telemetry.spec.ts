import { ExecutionContext, ExecutionResult, ExecutionTimeoutError, ExecutionTransport } from '@axisparkjs/engine';
import { SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import { TestTelemetry } from '../../test/test-telemetry';
import { ExecutionTelemetry } from './execution-telemetry';
import { HttpRequestStates } from './http-request-states';
import { TelemetrySignals } from './telemetry-signals';

describe('ExecutionTelemetry', () => {
    class ChatGateway {}
    class CatalogServer {}
    let otel: TestTelemetry;
    let telemetry: ExecutionTelemetry;

    beforeEach(() => {
        otel = new TestTelemetry().register();
        telemetry = new ExecutionTelemetry(new TelemetrySignals(otel.tracer(), otel.meter()), new HttpRequestStates());
    });

    afterEach(async () => {
        await otel.shutdown();
    });

    const success: ExecutionResult = { outcome: 'success', cacheHit: false };
    const run = (context: object, result: ExecutionResult = success) => telemetry.wrap(context as ExecutionContext, async () => result);
    const websocket = (event: string | RegExp) => ({
        target: ChatGateway,
        propertyKey: 'message',
        transport: ExecutionTransport.WebSocket,
        message: { event: 'chat:room-42' },
        definition: { event }
    });
    const mcp = (capability: string, definition: object) => ({
        target: CatalogServer,
        propertyKey: 'handle',
        transport: ExecutionTransport.Mcp,
        request: { capability, uri: 'products://42' },
        definition
    });

    describe('WebSocket', () => {
        it('should name the span with the registered event', async () => {
            await run(websocket('chat'));

            const [span] = otel.finishedSpans();
            expect(span.name).toBe('chat');
            expect(span.kind).toBe(SpanKind.CONSUMER);
            expect(span.attributes).toMatchObject({
                'axispark.transport': 'websocket',
                'axispark.handler': 'ChatGateway.message',
                'axispark.websocket.event': 'chat'
            });
        });

        it('should name the span with the pattern of a regex event, never with the received event', async () => {
            await run(websocket(/^chat:/));

            const [span] = otel.finishedSpans();
            expect(span.name).toBe('/^chat:/');
            expect(span.attributes['axispark.websocket.event']).toBe('/^chat:/');
        });
    });

    describe('GraphQL', () => {
        const graphql = (kind: string, name?: string) => ({
            target: CatalogServer,
            propertyKey: 'user',
            transport: ExecutionTransport.GraphQL,
            operation: { type: 'query', name },
            definition: { parentType: kind === 'field' ? 'User' : 'Query', fieldName: kind === 'field' ? 'posts' : 'user', kind }
        });

        it('should name the span of a root field with the operation type, as a server span with the operation attributes', async () => {
            await run(graphql('query', 'GetUser'));

            const [span] = otel.finishedSpans();
            expect(span.name).toBe('query Query.user');
            expect(span.kind).toBe(SpanKind.SERVER);
            expect(span.attributes).toMatchObject({
                'graphql.operation.type': 'query',
                'graphql.operation.name': 'GetUser',
                'axispark.graphql.field': 'Query.user'
            });
        });

        it('should record the fields of the object types as internal spans, without the name of an anonymous operation', async () => {
            await run(graphql('field'));

            const [span] = otel.finishedSpans();
            expect(span.name).toBe('query User.posts');
            expect(span.kind).toBe(SpanKind.INTERNAL);
            expect(span.attributes['graphql.operation.name']).toBeUndefined();
        });

        it('should name the span with the handler without a definition', async () => {
            await run({ target: CatalogServer, propertyKey: 'user', transport: ExecutionTransport.GraphQL });

            expect(otel.finishedSpans()[0].name).toBe('CatalogServer.user');
        });
    });

    describe('gRPC', () => {
        const grpc = (response?: { code: number }) => ({
            target: CatalogServer,
            propertyKey: 'getUser',
            transport: ExecutionTransport.Grpc,
            definition: { service: 'users.v1.UserService', name: 'GetUser' },
            response
        });

        it('should name the span with the service and the method, with the rpc attributes and the status code', async () => {
            await run(grpc({ code: 5 }));

            const [span] = otel.finishedSpans();
            expect(span.name).toBe('users.v1.UserService/GetUser');
            expect(span.kind).toBe(SpanKind.SERVER);
            expect(span.attributes).toMatchObject({
                'rpc.system': 'grpc',
                'rpc.service': 'users.v1.UserService',
                'rpc.method': 'GetUser',
                'rpc.grpc.status_code': 5
            });
        });

        it('should not set the status code when the call was not answered', async () => {
            await run(grpc());

            expect(otel.finishedSpans()[0].attributes['rpc.grpc.status_code']).toBeUndefined();
        });

        it('should name the span with the handler without a definition', async () => {
            await run({ target: CatalogServer, propertyKey: 'getUser', transport: ExecutionTransport.Grpc });

            expect(otel.finishedSpans()[0].name).toBe('CatalogServer.getUser');
        });
    });

    describe('MCP', () => {
        it('should name the span with the capability and the name of the tool', async () => {
            await run(mcp('tool', { name: 'search' }));

            const [span] = otel.finishedSpans();
            expect(span.name).toBe('tool search');
            expect(span.kind).toBe(SpanKind.SERVER);
            expect(span.attributes).toMatchObject({ 'axispark.mcp.capability': 'tool', 'axispark.mcp.name': 'search' });
        });

        it('should name the span of a resource with its URI template, never with the requested URI', async () => {
            await run(mcp('resource', { name: 'product', uri: 'products://{id}' }));

            const [span] = otel.finishedSpans();
            expect(span.name).toBe('resource products://{id}');
            expect(span.attributes['axispark.mcp.name']).toBe('products://{id}');
        });
    });

    describe('other transports', () => {
        it('should name the span with the handler', async () => {
            await run({ target: ChatGateway, propertyKey: 'run', transport: ExecutionTransport.Other });

            const [span] = otel.finishedSpans();
            expect(span.name).toBe('ChatGateway.run');
            expect(span.kind).toBe(SpanKind.INTERNAL);
        });

        it('should name the span with the handler when the context has no definition', async () => {
            await run({ target: ChatGateway, propertyKey: 'message', transport: ExecutionTransport.WebSocket });
            await run({ target: CatalogServer, propertyKey: 'handle', transport: ExecutionTransport.Mcp });
            await run({ target: CatalogServer, propertyKey: 'list', transport: ExecutionTransport.Http });

            expect(otel.finishedSpans().map((span) => span.name)).toEqual(['ChatGateway.message', 'CatalogServer.handle', 'CatalogServer.list']);
        });
    });

    describe('outcomes', () => {
        it('should run the execution inside its span', async () => {
            let active: string | undefined;
            await telemetry.wrap(websocket('chat') as unknown as ExecutionContext, async () => {
                active = trace.getActiveSpan()?.spanContext().spanId;
                return success;
            });

            expect(active).toBe(otel.finishedSpans()[0].spanContext().spanId);
        });

        it('should mark the errors and the timeouts as errors, but not the aborted executions', async () => {
            await run(websocket('error'), { outcome: 'error', error: new TypeError('invalid'), cacheHit: false });
            await run(websocket('timeout'), { outcome: 'timeout', error: new ExecutionTimeoutError(10, 'websocket'), cacheHit: false });
            await run(websocket('aborted'), { outcome: 'aborted', error: new Error('disconnected'), cacheHit: false });

            const [error, timeout, aborted] = otel.finishedSpans();
            expect(error.status).toEqual({ code: SpanStatusCode.ERROR, message: 'invalid' });
            expect(error.attributes['error.type']).toBe('TypeError');
            expect(timeout.status.code).toBe(SpanStatusCode.ERROR);
            expect(timeout.attributes['error.type']).toBe('ExecutionTimeoutError');
            expect(aborted.status.code).toBe(SpanStatusCode.UNSET);
            expect(aborted.attributes.outcome).toBe('aborted');
        });

        it('should record the executions that fail outside the handler and rethrow their error', async () => {
            const error = new Error('after step');

            await expect(
                telemetry.wrap(websocket('chat') as unknown as ExecutionContext, async () => {
                    throw error;
                })
            ).rejects.toBe(error);

            const [span] = otel.finishedSpans();
            expect(span.attributes.outcome).toBe('error');
            expect(span.status.code).toBe(SpanStatusCode.ERROR);
        });

        it('should record the duration with the transport, the handler, the outcome and the cache hit', async () => {
            await run(websocket('chat'), { outcome: 'success', cacheHit: true });

            expect(await otel.dataPoints('axispark.execution.duration')).toEqual([
                expect.objectContaining({
                    attributes: {
                        'axispark.transport': 'websocket',
                        'axispark.handler': 'ChatGateway.message',
                        outcome: 'success',
                        'axispark.cache.hit': true
                    },
                    value: expect.objectContaining({ count: 1 })
                })
            ]);
        });
    });
});
