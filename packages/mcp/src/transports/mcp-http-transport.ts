import { HttpServer } from '@axisparkjs/common';
import { HttpServerMount } from '@axisparkjs/http';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { hostHeaderValidation, originValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { createServer, IncomingMessage, Server as NodeHttpServer, ServerResponse } from 'node:http';
import { McpServerProvider, McpTransport } from './mcp-transport';

type McpHttpHandler = ReturnType<typeof createMcpHandler>;
type HeaderValidator = (req: IncomingMessage, res: ServerResponse) => boolean;

/**
 * Options of the MCP Streamable HTTP transport.
 */
export interface McpHttpTransportOptions {
    /** The path of the MCP endpoint, including the base path of the HTTP plugin when the transport is mounted on its server. */
    path: string;
    /** The port of the standalone HTTP server. Ignored when `server` is given. */
    port?: number;
    /** An existing HTTP server, such as the HTTP plugin server, where the endpoint is mounted. Other requests are passed to the listeners of that server. */
    server?: HttpServer;
    /** The host names accepted in the `Host` header. All hosts are accepted when it is not set. */
    allowedHosts?: string[];
    /** The host names accepted in the `Origin` header. All origins are accepted when it is not set. */
    allowedOrigins?: string[];
    /** A callback for errors that do not reach a handler. */
    onError?: (error: Error) => void;
}

/**
 * Normalizes a path: it adds a leading slash and removes the trailing slashes.
 * @param path The path to normalize.
 * @returns The normalized path.
 * @deprecated Use `HttpServerMount.normalizePath()` from `@axisparkjs/http`.
 */
export function normalizeMcpPath(path: string): string {
    return HttpServerMount.normalizePath(path);
}

/**
 * An MCP transport that serves the Streamable HTTP protocol on a path. It opens its own HTTP server, or mounts the endpoint on an existing one.
 */
export class McpHttpTransport implements McpTransport {
    private readonly path: string;
    private readonly validators: HeaderValidator[] = [];
    private handler?: McpHttpHandler;
    private nodeHandler?: ReturnType<typeof toNodeHandler>;
    private ownServer?: NodeHttpServer;
    private mount?: HttpServerMount;

    constructor(
        private readonly provider: McpServerProvider,
        private readonly options: McpHttpTransportOptions
    ) {
        this.path = HttpServerMount.normalizePath(options.path);
        if (options.allowedHosts) this.validators.push(hostHeaderValidation(options.allowedHosts));
        if (options.allowedOrigins) this.validators.push(originValidation(options.allowedOrigins));
    }

    /**
     * The path of the MCP endpoint.
     */
    get endpoint(): string {
        return this.path;
    }

    async start(): Promise<void> {
        this.handler = createMcpHandler(() => this.provider(), { onerror: this.options.onError });
        this.nodeHandler = toNodeHandler(this.handler, { onerror: this.options.onError });

        if (this.options.server) {
            this.mount = new HttpServerMount(this.options.server, this.path);
            this.mount.mountRequest((req, res) => this.serve(req, res));
            return;
        }

        const server = createServer((req, res) => {
            if (!this.handle(req, res)) {
                res.writeHead(404, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Not Found' }));
            }
        });
        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(this.options.port, () => resolve());
        });
        this.ownServer = server;
    }

    async stop(): Promise<void> {
        await this.handler?.close();
        this.handler = undefined;
        this.nodeHandler = undefined;

        this.mount?.unmount();
        this.mount = undefined;
        if (this.ownServer) {
            const server = this.ownServer;
            this.ownServer = undefined;
            server.closeAllConnections();
            await new Promise<void>((resolve) => server.close(() => resolve()));
        }
    }

    /**
     * Serves a request when its path is the MCP endpoint.
     * @returns True when the request was handled by the transport.
     */
    private handle(req: IncomingMessage, res: ServerResponse): boolean {
        const path = HttpServerMount.normalizePath((req.url ?? '/').split('?')[0]);
        if (path !== this.path) return false;

        this.serve(req, res);
        return true;
    }

    /**
     * Serves a request to the MCP endpoint.
     */
    private serve(req: IncomingMessage, res: ServerResponse): void {
        if (!this.nodeHandler) {
            res.writeHead(503, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'MCP transport is not running' }));
            return;
        }
        for (const validate of this.validators) {
            if (!validate(req, res)) return;
        }

        void this.nodeHandler(req, res);
    }
}
