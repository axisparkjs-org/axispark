import { randomUUID } from 'node:crypto';
import { connectionCloseSignal, WebSocketConnection } from '@axisparkjs/websocket';
import { WebSocket } from 'ws';
import type { WsRoomRegistry } from '../adapter/ws-room-registry';
import { WsEnvelope } from './ws-envelope';

/**
 * A connection of the `ws` adapter. There is one per socket, shared by all its events.
 */
export class WsWebSocketConnection implements WebSocketConnection {
    public readonly id = randomUUID();
    /**
     * Aborted with a `ClientDisconnectedError` when the socket is closed.
     */
    public readonly signal: AbortSignal;
    private closedByServer = false;

    /**
     * @param socket The socket of the connection.
     * @param namespace The namespace of the connection.
     * @param remoteAddress The address of the client.
     * @param registry The rooms of the namespace. The connection joins the room of its own id, as in Socket.IO, and leaves every room when it is closed.
     */
    constructor(
        private readonly socket: WebSocket,
        public readonly namespace: string,
        public readonly remoteAddress: string | undefined,
        private readonly registry: WsRoomRegistry<WsWebSocketConnection>
    ) {
        this.signal = connectionCloseSignal(!this.connected, (listener) => socket.once('close', listener));
        socket.once('close', () => this.registry.leaveAll(this));
        this.join(this.id);
    }

    get rooms(): readonly string[] {
        return this.registry.getRooms(this);
    }

    get connected(): boolean {
        return this.socket.readyState === WebSocket.OPEN;
    }

    /** Whether the server has closed the connection, so the messages that are still received from the client must be ignored. */
    get closing(): boolean {
        return this.closedByServer;
    }

    emit<TData = unknown>(event: string, data?: TData): void {
        this.send({ event, data });
    }

    /**
     * Sends an envelope to the client. It does nothing when the connection is not open.
     * @param envelope The envelope to send.
     */
    send(envelope: WsEnvelope): void {
        this.sendText(JSON.stringify(envelope));
    }

    join(room: string): void {
        // A closed connection has already left its rooms, and it would never leave a new one.
        if (this.connected) this.registry.join(room, this);
    }

    leave(room: string): void {
        this.registry.leave(room, this);
    }

    /**
     * Sends an event to the other connections of a room of the namespace. As in the Socket.IO adapter, this connection does not receive it.
     */
    broadcast<TData = unknown>(room: string, event: string, data?: TData): void {
        const text = JSON.stringify({ event, data });
        for (const connection of this.registry.getMembers(room)) {
            if (connection !== this) connection.sendText(text);
        }
    }

    /**
     * Closes the connection.
     * @param code The close code: `1000` (the default), another code of the protocol that can be sent, or a code of the application between `3000` and `4999`.
     * @param reason The reason, of up to 123 bytes.
     */
    close(code = 1000, reason?: string): void {
        this.socket.close(code, reason);
        this.closedByServer = true;
    }

    private sendText(text: string): void {
        if (this.connected) this.socket.send(text);
    }
}
