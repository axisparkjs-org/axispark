import { ExecutionContext, ExecutionInstrumentation, ExecutionResult, ExecutionTransport } from '@axisparkjs/engine';
import type { HttpContext } from '@axisparkjs/http';
import { Attributes, context as otelContext, Histogram, Span, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import { TelemetryAttributes as A, TelemetryMetrics } from '../semantics';
import { HttpRequestState, HttpRequestStates } from './http-request-states';
import { TelemetrySignals } from './telemetry-signals';

/** The fields of the WebSocket context read by the instrumentation, so the package does not depend on `@axisparkjs/websocket`. */
interface WebSocketLikeContext extends ExecutionContext {
    definition?: { event: string | RegExp };
}

/** The fields of the MCP context read by the instrumentation, so the package does not depend on `@axisparkjs/mcp`. */
interface McpLikeContext extends ExecutionContext {
    request?: { capability?: string };
    definition?: { name: string; uri?: string };
}

/** The fields of the GraphQL context read by the instrumentation, so the package does not depend on `@axisparkjs/graphql`. */
interface GraphQLLikeContext extends ExecutionContext {
    operation?: { type: string; name?: string };
    definition?: { parentType: string; fieldName: string; kind: string };
}

/** The fields of the gRPC context read by the instrumentation, so the package does not depend on `@axisparkjs/grpc`. */
interface GrpcLikeContext extends ExecutionContext {
    definition?: { service: string; name: string };
    response?: { code: number };
}

/** The name, the kind and the attributes of the span of an execution. */
interface SpanDescription {
    name: string;
    kind: SpanKind;
    attributes: Attributes;
}

/**
 * Observes every execution of the `ExecutionEngine`: it records the `axispark.execution.duration` histogram and runs the execution inside
 * its span, so the spans created by the handler are its children.
 *
 * - HTTP: the span is named `<METHOD> <route>` with the template of the route, and starts when the request started. It is ended by the
 *   `HttpTelemetry`, after the response is sent.
 * - WebSocket: the span is named with the registered event, or its pattern for regex events, never with the received event.
 * - MCP: the span is named `<capability> <name>`, with the URI template of the resources, never the requested URI.
 * - GraphQL: the span is named `<operation type> <Type>.<field>`, with the type and the name of the operation. The root fields are
 *   `SERVER` spans, and the fields of the object types (`@ResolveField()`) are `INTERNAL` spans.
 * - gRPC: the span is named `<package.Service>/<Method>`, with the `rpc.*` attributes and the status code of the call.
 * - Other transports: the span is named `Class.method`.
 */
export class ExecutionTelemetry implements ExecutionInstrumentation {
    private readonly duration?: Histogram;

    constructor(
        private readonly signals: TelemetrySignals,
        private readonly httpRequests: HttpRequestStates
    ) {
        this.duration = signals.meter?.createHistogram(TelemetryMetrics.EXECUTION_DURATION, {
            description: 'The duration of the executions of the handlers of every transport.',
            unit: 's'
        });
    }

    public async wrap(context: ExecutionContext, next: () => Promise<ExecutionResult>): Promise<void> {
        if (this.signals.ignores(context)) {
            await next();
            return;
        }

        const handler = TelemetrySignals.handlerOf(context);
        const httpRequest = context.transport === ExecutionTransport.Http ? this.httpRequests.get(context) : undefined;
        const span = this.startSpan(context, handler, httpRequest);
        const start = performance.now();

        let result: ExecutionResult;
        try {
            result = span ? await otelContext.with(trace.setSpan(otelContext.active(), span), next) : await next();
        } catch (error) {
            // The execution failed outside the handler, such as an after step or the response.
            this.end(context, handler, start, span, { outcome: 'error', error: error as Error, cacheHit: false }, !httpRequest);
            throw error;
        }
        this.end(context, handler, start, span, result, !httpRequest);
    }

    private startSpan(context: ExecutionContext, handler: string, httpRequest: HttpRequestState | undefined): Span | undefined {
        const tracer = this.signals.tracer;
        if (!tracer) return undefined;

        const { name, kind, attributes } = this.describe(context, handler);
        const span = tracer.startSpan(name, { kind, attributes, startTime: httpRequest?.startTime });
        if (httpRequest) httpRequest.span = span;
        return span;
    }

    private describe(context: ExecutionContext, handler: string): SpanDescription {
        const attributes: Attributes = { [A.TRANSPORT]: context.transport, [A.HANDLER]: handler };

        switch (context.transport) {
            case ExecutionTransport.Http: {
                const route = (context as Partial<HttpContext>).route;
                if (!route) break;
                const method = route.httpMethod.toUpperCase();
                attributes[A.HTTP_REQUEST_METHOD] = method;
                attributes[A.HTTP_ROUTE] = route.path;
                return { name: `${method} ${route.path}`, kind: SpanKind.SERVER, attributes };
            }
            case ExecutionTransport.WebSocket: {
                const event = (context as WebSocketLikeContext).definition?.event;
                if (event === undefined) break;
                attributes[A.WEBSOCKET_EVENT] = String(event);
                return { name: String(event), kind: SpanKind.CONSUMER, attributes };
            }
            case ExecutionTransport.Mcp: {
                const { request, definition } = context as McpLikeContext;
                if (!request?.capability || !definition) break;
                // Resources are identified by their URI, which is the template for the resources registered with one.
                const name = definition.uri ?? definition.name;
                attributes[A.MCP_CAPABILITY] = request.capability;
                attributes[A.MCP_NAME] = name;
                return { name: `${request.capability} ${name}`, kind: SpanKind.SERVER, attributes };
            }
            case ExecutionTransport.GraphQL: {
                const { operation, definition } = context as GraphQLLikeContext;
                if (!operation || !definition) break;
                const field = `${definition.parentType}.${definition.fieldName}`;
                attributes[A.GRAPHQL_OPERATION_TYPE] = operation.type;
                if (operation.name) attributes[A.GRAPHQL_OPERATION_NAME] = operation.name;
                attributes[A.GRAPHQL_FIELD] = field;
                return { name: `${operation.type} ${field}`, kind: definition.kind === 'field' ? SpanKind.INTERNAL : SpanKind.SERVER, attributes };
            }
            case ExecutionTransport.Grpc: {
                const { definition } = context as GrpcLikeContext;
                if (!definition) break;
                attributes[A.RPC_SYSTEM] = 'grpc';
                attributes[A.RPC_SERVICE] = definition.service;
                attributes[A.RPC_METHOD] = definition.name;
                return { name: `${definition.service}/${definition.name}`, kind: SpanKind.SERVER, attributes };
            }
        }

        return { name: handler, kind: context.transport === ExecutionTransport.Other ? SpanKind.INTERNAL : SpanKind.SERVER, attributes };
    }

    /**
     * Records the duration and completes the span. The span of an HTTP request is not ended here: the `HttpTelemetry` ends it with the
     * status code of the response.
     */
    private end(context: ExecutionContext, handler: string, start: number, span: Span | undefined, result: ExecutionResult, endSpan: boolean): void {
        this.duration?.record(TelemetrySignals.secondsSince(start), {
            [A.TRANSPORT]: context.transport,
            [A.HANDLER]: handler,
            [A.OUTCOME]: result.outcome,
            [A.CACHE_HIT]: result.cacheHit
        });
        if (!span) return;

        span.setAttributes({ [A.OUTCOME]: result.outcome, [A.CACHE_HIT]: result.cacheHit });
        const grpcStatus = context.transport === ExecutionTransport.Grpc ? (context as GrpcLikeContext).response?.code : undefined;
        if (grpcStatus !== undefined) span.setAttribute(A.RPC_GRPC_STATUS_CODE, grpcStatus);
        if (!endSpan) return;

        // The aborted executions are not errors: the client stopped waiting.
        if ((result.outcome === 'error' || result.outcome === 'timeout') && result.error) {
            span.setAttribute(A.ERROR_TYPE, TelemetrySignals.errorTypeOf(result.error));
            span.setStatus({ code: SpanStatusCode.ERROR, message: result.error.message });
            span.recordException(result.error);
        }
        span.end();
    }
}
