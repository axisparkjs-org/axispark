import { createServer, IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { HttpServer } from '@axisparkjs/common';
import { Inject, Injectable } from '@axisparkjs/di';
import { Logger } from '@axisparkjs/logger';
import {
    compileTrustProxy,
    resolveClientAddress,
    TrustProxyFunction,
    WEBSOCKET_LOGGER,
    WEBSOCKET_OPTIONS,
    WebSocketAdapter,
    WebSocketContext,
    WebSocketEventDefinition
} from '@axisparkjs/websocket';
import { WebSocket, WebSocketServer } from 'ws';
import type { WsWebSocketPluginOptions } from '../plugin/ws-websocket-plugin-options';
import { WsWebSocketConnection } from '../types/ws-websocket-connection';
import { WsWebSocketMessage } from '../types/ws-websocket-message';
import { WsHeartbeat } from './ws-heartbeat';
import { WsNamespace } from './ws-namespace';

/**
 * A WebSocket adapter for the standard protocol, based on `ws`. Any standard client can connect to it, and the messages are JSON envelopes
 * (`WsEnvelope`). The namespaces are paths: the connections to `<path>/chat` belong to the `/chat` namespace.
 */
@Injectable()
export class WsWebSocketAdapter implements WebSocketAdapter {
    /** The default maximum size of a message, in bytes. */
    static readonly DEFAULT_MAX_PAYLOAD = 1024 * 1024;
    /** The default milliseconds between the pings. */
    static readonly DEFAULT_HEARTBEAT_INTERVAL = 30_000;
    /** Milliseconds to wait for the clients to answer the close of their connections when the server stops. */
    private static readonly FORCE_CLOSE_TIMEOUT = 5_000;

    private server: Server;
    private webSocketServer: WebSocketServer;
    private heartbeat: WsHeartbeat;
    private readonly registeredEvents: WebSocketEventDefinition[] = [];
    /** The namespaces by their path, without the final slash. */
    private readonly namespaces = new Map<string, WsNamespace>();
    private readonly connections = new Set<WsWebSocketConnection>();
    private readonly basePath: string;
    private readonly trustProxy: TrustProxyFunction | undefined;

    constructor(
        @Inject(WEBSOCKET_OPTIONS)
        private readonly options: WsWebSocketPluginOptions,
        @Inject(WEBSOCKET_LOGGER)
        private readonly logger: Logger
    ) {
        this.basePath = this.trimSlash(options.path ?? '/websocket');
        this.trustProxy = compileTrustProxy(options.trustProxy);
    }

    initialize(server?: HttpServer): void {
        this.webSocketServer = new WebSocketServer({
            noServer: true,
            maxPayload: this.options.maxPayload ?? WsWebSocketAdapter.DEFAULT_MAX_PAYLOAD,
            perMessageDeflate: this.options.perMessageDeflate ?? false
        });
        this.heartbeat = new WsHeartbeat(this.webSocketServer.clients, this.options.heartbeatInterval ?? WsWebSocketAdapter.DEFAULT_HEARTBEAT_INTERVAL);
        this.server =
            this.options.useHttpPluginServer && server
                ? (server as Server)
                : createServer((_request, response) => response.writeHead(426, { Connection: 'Upgrade', Upgrade: 'websocket' }).end());
        this.server.on('upgrade', this.onUpgrade);
    }

    getRegisteredEvents(): readonly WebSocketEventDefinition[] {
        return this.registeredEvents;
    }

    registerEvents(events: readonly WebSocketEventDefinition[]): void {
        this.registeredEvents.push(...events);

        for (const event of events) {
            const path = this.basePath + this.trimSlash(event.namespace);
            const namespace = this.namespaces.get(path) ?? new WsNamespace(event.namespace);
            namespace.register(event);
            this.namespaces.set(path, namespace);
        }
    }

    /**
     * Starts the heartbeat and, when the server is not the server of the HTTP plugin, listens on the configured port.
     * @returns A promise that resolves when the server is listening, and rejects with the `listen` error, such as `EADDRINUSE`.
     */
    async start(): Promise<void> {
        if (!this.options.useHttpPluginServer) {
            await new Promise<void>((resolve, reject) => {
                this.server.once('error', reject);
                this.server.listen(this.options.port ?? 3000, () => {
                    this.server.off('error', reject);
                    resolve();
                });
            });
        }
        this.heartbeat.start();
    }

    /**
     * Closes every connection with the code `1001` and stops the server, unless it is the server of the HTTP plugin. The connections whose
     * client does not answer the close are terminated after 5 seconds.
     */
    async stop(): Promise<void> {
        // The adapter was not initialized, because the plugin failed before.
        if (!this.webSocketServer) return;

        this.heartbeat.stop();
        this.server.off('upgrade', this.onUpgrade);

        for (const connection of this.connections) connection.close(1001, 'Server shutting down');
        const forceClose = setTimeout(() => {
            for (const socket of this.webSocketServer.clients) socket.terminate();
        }, WsWebSocketAdapter.FORCE_CLOSE_TIMEOUT);
        // It waits until the last connection is closed.
        await new Promise<void>((resolve) => this.webSocketServer.close(() => resolve()));
        clearTimeout(forceClose);

        if (!this.options.useHttpPluginServer && this.server.listening) {
            await new Promise<void>((resolve) => {
                this.server.close(() => resolve());
                this.server.closeAllConnections();
            });
        }
    }

    private readonly onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer): void => {
        const path = this.trimSlash((request.url ?? '').split('?')[0]);
        const namespace = this.namespaces.get(path);
        if (namespace) {
            this.webSocketServer.handleUpgrade(request, socket, head, (webSocket) => this.onConnection(webSocket, request, namespace));
            return;
        }

        // Another listener of the shared server can handle the paths that do not belong to the plugin.
        const isOwnPath = path === this.basePath || path.startsWith(`${this.basePath}/`);
        if (!isOwnPath && this.server.listenerCount('upgrade') > 1) return;

        socket.on('error', () => socket.destroy());
        socket.once('finish', () => socket.destroy());
        socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    };

    private onConnection(socket: WebSocket, request: IncomingMessage, namespace: WsNamespace): void {
        const address = resolveClientAddress(request.socket.remoteAddress, request.headers, this.trustProxy);
        const connection = new WsWebSocketConnection(socket, namespace.name, address, namespace.rooms);

        this.connections.add(connection);
        socket.once('close', () => this.connections.delete(connection));
        // `ws` closes the socket after an error, such as a message bigger than `maxPayload`.
        socket.on('error', (error) => this.logger.warn(`Error in the WebSocket connection ${connection.id}: ${error.message}`));
        this.heartbeat.watch(socket);

        // The messages received while the `connection` events are running wait for them, in order.
        let ready: Promise<void> | undefined;
        socket.on('message', (data) => {
            const raw = data.toString();
            if (ready) ready.then(() => this.onMessage(connection, namespace, raw));
            else this.onMessage(connection, namespace, raw);
        });
        if (namespace.connectionEvents.length > 0) {
            ready = this.run(namespace.connectionEvents, { connection }).then(() => {
                ready = undefined;
            });
        }
    }

    private onMessage(connection: WsWebSocketConnection, namespace: WsNamespace, raw: string): void {
        if (connection.closing) return;

        const envelope = WsWebSocketMessage.parse(raw);
        if (!envelope) {
            this.logger.warn(`Ignored a message of the WebSocket connection ${connection.id}: it is not a JSON object with an 'event'`);
            return;
        }

        const message = new WsWebSocketMessage(envelope, raw, (reply) => connection.send(reply));
        this.run(namespace.match(envelope.event), { connection, message });
    }

    /** Runs the handlers of the events. It never rejects: the errors that the engine does not handle are logged. */
    private async run(events: readonly WebSocketEventDefinition[], context: Pick<WebSocketContext, 'connection' | 'message'>): Promise<void> {
        await Promise.all(
            events.map(async (event) => {
                try {
                    await event.handler({ ...context });
                } catch (error) {
                    await this.logger.error(`Error handling the WebSocket event '${event.event}'`, error as Error);
                }
            })
        );
    }

    private trimSlash(path: string): string {
        return path.endsWith('/') ? path.slice(0, -1) : path;
    }
}
