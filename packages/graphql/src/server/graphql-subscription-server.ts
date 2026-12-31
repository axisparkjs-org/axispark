import { HttpServer } from '@axisparkjs/common';
import { ClientDisconnectedError } from '@axisparkjs/engine';
import { HttpServerMount } from '@axisparkjs/http';
import { GraphQLSchema, validate } from 'graphql';
import { useServer } from 'graphql-ws/use/ws';
import { WebSocketServer } from 'ws';
import { GraphQLClientAddress } from './graphql-client-address';
import { GraphQLOperationFactory } from './graphql-operation-factory';
import { GraphQLValidationRules } from './graphql-validation-rules';

/**
 * Options of the GraphQL subscription server.
 */
export interface GraphQLSubscriptionServerOptions {
    /** The executable schema. */
    schema: GraphQLSchema;
    /** The path of the WebSocket endpoint. */
    path: string;
    /** The validation rules of the documents. */
    rules: GraphQLValidationRules;
    /** Resolves the addresses of the clients. */
    address: GraphQLClientAddress;
    /** Creates the state of the operations. */
    operations: GraphQLOperationFactory;
    /** The milliseconds a client has to send its `connection_init` message. */
    connectionInitWaitTimeout?: number;
}

/** The close code sent to the clients when the server stops. */
const GOING_AWAY = 1001;

/**
 * Serves the operations over WebSocket with the `graphql-transport-ws` protocol of `graphql-ws`, mainly the subscriptions. It is attached
 * to the upgrades of a path of an HTTP server, so it coexists with the `WebSocketPlugin` on the same server. The signal of each operation is
 * aborted when the subscription completes or the socket is closed.
 */
export class GraphQLSubscriptionServer {
    public readonly path: string;
    private readonly wss = new WebSocketServer({ noServer: true });
    private readonly controllers = new WeakMap<object, Map<string, AbortController>>();
    private disposable?: { dispose(): void | Promise<void> };
    private mount?: HttpServerMount;

    constructor(private readonly options: GraphQLSubscriptionServerOptions) {
        this.path = HttpServerMount.normalizePath(options.path);
    }

    /**
     * Attaches the server to the upgrades of the path on an HTTP server.
     * @param server The HTTP server.
     */
    public attach(server: HttpServer): void {
        const { schema, rules, address, operations, connectionInitWaitTimeout } = this.options;
        this.disposable = useServer(
            {
                schema,
                connectionInitWaitTimeout,
                validate: (validationSchema, document) => validate(validationSchema, document, rules.rules),
                context: (ctx, id) => {
                    const controller = new AbortController();
                    this.controllersOf(ctx).set(id, controller);
                    const { request } = ctx.extra;
                    const operationRequest = {
                        headers: request.headers,
                        remoteAddress: address.resolve(request.socket?.remoteAddress, request.headers),
                        connectionParams: ctx.connectionParams
                    };
                    return operations.create(operationRequest, controller.signal, (reason) => controller.abort(reason)) as unknown as Record<string, unknown>;
                },
                onComplete: (ctx, id) => this.abort(ctx, id),
                onClose: (ctx) => {
                    for (const id of [...this.controllersOf(ctx).keys()]) this.abort(ctx, id);
                }
            },
            this.wss
        );

        this.mount = new HttpServerMount(server, this.path);
        this.mount.mountUpgrade((req, socket, head) => this.wss.handleUpgrade(req, socket, head, (ws) => this.wss.emit('connection', ws, req)));
    }

    /**
     * Closes the connections with `1001 Going away` and detaches the server.
     */
    public async close(): Promise<void> {
        this.mount?.unmount();
        this.mount = undefined;
        for (const client of this.wss.clients) client.close(GOING_AWAY, 'Going away');
        await this.disposable?.dispose();
        this.disposable = undefined;
        await new Promise<void>((resolve) => this.wss.close(() => resolve()));
    }

    private controllersOf(ctx: object): Map<string, AbortController> {
        let controllers = this.controllers.get(ctx);
        if (!controllers) {
            controllers = new Map();
            this.controllers.set(ctx, controllers);
        }
        return controllers;
    }

    private abort(ctx: object, id: string): void {
        const controllers = this.controllersOf(ctx);
        controllers.get(id)?.abort(new ClientDisconnectedError('The client completed the GraphQL operation or closed the connection'));
        controllers.delete(id);
    }
}
