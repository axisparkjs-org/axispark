import { HttpServer } from '@axisparkjs/common';
import { clientDisconnectSignal, HttpServerMount } from '@axisparkjs/http';
import { GraphQLSchema } from 'graphql';
import { createHandler } from 'graphql-http/lib/use/http';
import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { GraphiQLPage } from './graphiql-page';
import { GraphQLClientAddress } from './graphql-client-address';
import { GraphQLOperationFactory } from './graphql-operation-factory';
import { GraphQLValidationRules } from './graphql-validation-rules';

/**
 * Options of the GraphQL HTTP server.
 */
export interface GraphQLHttpServerOptions {
    /** The executable schema. */
    schema: GraphQLSchema;
    /** The path of the endpoint, with the base path of the HTTP plugin when it is mounted on its server. */
    path: string;
    /** The validation rules of the documents. */
    rules: GraphQLValidationRules;
    /** Resolves the addresses of the clients. */
    address: GraphQLClientAddress;
    /** Creates the state of the operations. */
    operations: GraphQLOperationFactory;
    /** The GraphiQL page, served to the `GET` requests that accept HTML. */
    graphiql?: GraphiQLPage;
}

/**
 * Serves the queries and the mutations over HTTP with `graphql-http`, on `GET` and `POST`. It opens its own server, where other paths are
 * answered with `404`, or it is mounted on a path of an existing server, such as the server of the HTTP plugin.
 */
export class GraphQLHttpServer {
    public readonly path: string;
    private readonly handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
    private ownServer?: Server;
    private mount?: HttpServerMount;

    constructor(private readonly options: GraphQLHttpServerOptions) {
        this.path = HttpServerMount.normalizePath(options.path);
        this.handler = createHandler<Record<string, unknown>>({
            schema: options.schema,
            validationRules: () => options.rules.rules,
            context: (req) => {
                const raw = req.raw as IncomingMessage;
                const request = { headers: raw.headers, remoteAddress: options.address.resolve(raw.socket?.remoteAddress, raw.headers) };
                return options.operations.create(request, clientDisconnectSignal((req.context as { res: ServerResponse }).res)) as unknown as Record<
                    string,
                    unknown
                >;
            }
        });
    }

    /**
     * The server where the endpoint is served: its own server, or the server it is mounted on.
     */
    public get server(): HttpServer | undefined {
        return this.ownServer;
    }

    /**
     * Mounts the endpoint on an existing server.
     * @param server The server, such as the server of the HTTP plugin.
     */
    public mountOn(server: HttpServer): void {
        this.mount = new HttpServerMount(server, this.path);
        this.mount.mountRequest((req, res) => this.serve(req, res));
    }

    /**
     * Opens its own server.
     * @param port The port of the server.
     * @returns The server.
     */
    public async listen(port: number): Promise<Server> {
        const server = createServer((req, res) => {
            if (HttpServerMount.normalizePath((req.url ?? '/').split('?')[0]) === this.path) this.serve(req, res);
            else res.writeHead(404, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Not Found' }));
        });
        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(port, () => resolve());
        });
        this.ownServer = server;
        return server;
    }

    /**
     * Unmounts the endpoint, or closes its own server.
     */
    public async close(): Promise<void> {
        this.mount?.unmount();
        this.mount = undefined;
        const server = this.ownServer;
        if (!server) return;
        this.ownServer = undefined;
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    /**
     * Serves a request to the endpoint.
     */
    private serve(req: IncomingMessage, res: ServerResponse): void {
        if (this.options.graphiql && req.method === 'GET' && (req.headers.accept ?? '').includes('text/html')) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(this.options.graphiql.html);
            return;
        }
        this.handler(req, res).catch((error: unknown) => {
            if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ errors: [{ message: error instanceof Error ? error.message : 'Internal server error' }] }));
        });
    }
}
