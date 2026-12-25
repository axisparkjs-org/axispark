import type { WebSocket } from 'ws';

/**
 * Detects the dead connections: it sends a ping to each socket on every interval, and terminates the sockets that did not answer the previous one.
 */
export class WsHeartbeat {
    private readonly pending = new WeakSet<WebSocket>();
    private timer?: NodeJS.Timeout;

    /**
     * @param sockets The open sockets.
     * @param interval The milliseconds between the pings. `0` disables the heartbeat.
     */
    constructor(
        private readonly sockets: ReadonlySet<WebSocket>,
        private readonly interval: number
    ) {}

    /** Listens to the pongs of a new socket. */
    watch(socket: WebSocket): void {
        socket.on('pong', () => this.pending.delete(socket));
    }

    start(): void {
        if (this.interval <= 0) return;
        this.timer = setInterval(() => this.check(), this.interval);
        this.timer.unref();
    }

    stop(): void {
        clearInterval(this.timer);
    }

    private check(): void {
        for (const socket of this.sockets) {
            if (this.pending.has(socket)) {
                socket.terminate();
            } else if (socket.readyState === socket.OPEN) {
                this.pending.add(socket);
                socket.ping();
            }
        }
    }
}
