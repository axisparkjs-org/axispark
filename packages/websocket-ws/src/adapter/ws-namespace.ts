import { WebSocketEventDefinition } from '@axisparkjs/websocket';
import { WsWebSocketConnection } from '../types/ws-websocket-connection';
import { WsRoomRegistry } from './ws-room-registry';

/**
 * The events and the rooms of a namespace.
 */
export class WsNamespace {
    public readonly rooms = new WsRoomRegistry<WsWebSocketConnection>();
    /** The events that run when a connection is open. */
    public readonly connectionEvents: WebSocketEventDefinition[] = [];
    private readonly messageEvents: WebSocketEventDefinition[] = [];

    constructor(public readonly name: string) {}

    register(event: WebSocketEventDefinition): void {
        (event.event === 'connection' ? this.connectionEvents : this.messageEvents).push(event);
    }

    /** Returns the events registered with a name, or with a regular expression that matches it. */
    match(name: string): WebSocketEventDefinition[] {
        return this.messageEvents.filter(({ event }) => (typeof event === 'string' ? event === name : this.test(event, name)));
    }

    private test(pattern: RegExp, name: string): boolean {
        // The global and sticky patterns keep the index of their last match.
        const lastIndex = pattern.lastIndex;
        pattern.lastIndex = 0;
        try {
            return pattern.test(name);
        } finally {
            pattern.lastIndex = lastIndex;
        }
    }
}
