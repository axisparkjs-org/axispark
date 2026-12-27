import { HttpServer } from '@axisparkjs/common';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';

/**
 * A listener of the `request` events of a Node.js HTTP server.
 */
export type HttpRequestListener = (req: IncomingMessage, res: ServerResponse) => void;

/**
 * A listener of the `upgrade` events of a Node.js HTTP server, such as a WebSocket handshake.
 */
export type HttpUpgradeListener = (req: IncomingMessage, socket: Duplex, head: Buffer) => void;

type ServerEvent = 'request' | 'upgrade';
type AnyListener = (...args: unknown[]) => void;

interface Mounted {
    listener: AnyListener;
    previous: AnyListener[];
}

/**
 * Mounts an endpoint on a path of an existing HTTP server, such as the server of the `HttpPlugin` (Express or Fastify adapter), without
 * breaking its other routes.
 *
 * Mounting an event takes the listeners the server has for it, removes them, and installs one listener that dispatches to the mounted
 * listener when the path of the request (without query string) is `path`, or to the previous listeners, in their original order,
 * otherwise. `unmount()` restores the previous listeners. Listeners added to the server after the mount receive every event.
 *
 * ```ts
 * const mount = new HttpServerMount(httpServer, '/graphql');
 * mount.mountRequest((req, res) => handler(req, res));
 * mount.mountUpgrade((req, socket, head) => wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req)));
 * // ...
 * mount.unmount();
 * ```
 */
export class HttpServerMount {
    /** The normalized path: leading slash, no trailing slashes, no repeated slashes. */
    public readonly path: string;

    private readonly mounted = new Map<ServerEvent, Mounted>();

    /**
     * @param server The HTTP server where the endpoint is mounted.
     * @param path The path of the endpoint. It is normalized with `HttpServerMount.normalizePath()`.
     */
    constructor(
        private readonly server: HttpServer,
        path: string
    ) {
        this.path = HttpServerMount.normalizePath(path);
    }

    /**
     * Normalizes a path: it adds a leading slash, collapses repeated slashes and removes the trailing slashes.
     * @param path The path to normalize.
     * @returns The normalized path, `/` for an empty path.
     */
    static normalizePath(path: string): string {
        // Without regular expressions: the path comes from the URL of the request, and the time must stay linear for any input.
        return `/${path
            .split('/')
            .filter((segment) => segment !== '')
            .join('/')}`;
    }

    /**
     * Serves the `request` events whose path (without query string) is `path`; every other request goes to the previous listeners.
     * Mounting again replaces the mounted listener.
     * @param listener The listener of the requests to `path`.
     */
    mountRequest(listener: HttpRequestListener): void {
        this.mount('request', listener as AnyListener, (previous, req, res) => {
            for (const original of previous) original.call(this.server, req, res);
        });
    }

    /**
     * Serves the `upgrade` events (WebSocket handshakes) whose path (without query string) is `path`. Upgrades for other paths go to the
     * previous `upgrade` listeners; when there are none, they are answered with `404 Not Found` and the socket is destroyed.
     * Mounting again replaces the mounted listener.
     * @param listener The listener of the upgrades to `path`.
     */
    mountUpgrade(listener: HttpUpgradeListener): void {
        this.mount('upgrade', listener as AnyListener, (previous, req, socket, head) => {
            if (previous.length === 0) {
                this.reject(socket as Duplex);
                return;
            }
            for (const original of previous) original.call(this.server, req, socket, head);
        });
    }

    /**
     * Removes the installed listeners and restores the previous ones in their original order. Idempotent.
     */
    unmount(): void {
        for (const event of [...this.mounted.keys()]) this.unmountEvent(event);
    }

    private mount(event: ServerEvent, target: AnyListener, fallback: (previous: AnyListener[], ...args: unknown[]) => void): void {
        this.unmountEvent(event);

        const emitter = this.emitter();
        const previous = emitter.listeners(event) as AnyListener[];
        const listener: AnyListener = (...args) => {
            const req = args[0] as IncomingMessage;
            if (this.matches(req)) target(...args);
            else fallback(previous, ...args);
        };

        emitter.removeAllListeners(event);
        emitter.on(event, listener);
        this.mounted.set(event, { listener, previous });
    }

    private unmountEvent(event: ServerEvent): void {
        const mounted = this.mounted.get(event);
        if (!mounted) return;

        const emitter = this.emitter();
        emitter.removeListener(event, mounted.listener);
        for (const listener of mounted.previous) emitter.on(event, listener);
        this.mounted.delete(event);
    }

    private matches(req: IncomingMessage): boolean {
        return HttpServerMount.normalizePath((req.url ?? '/').split('?')[0]) === this.path;
    }

    private reject(socket: Duplex): void {
        socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n', () => socket.destroy());
    }

    private emitter(): NodeJS.EventEmitter {
        return this.server as unknown as NodeJS.EventEmitter;
    }
}
