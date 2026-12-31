import { ExecutionContext } from '@axisparkjs/engine';
import { WebSocketMessage } from './websocket-message';
import { WebSocketConnection } from './websocket-connection';
import type { WebSocketEventDefinition } from '../events/websocket-event-definition';

/**
 * Represents the context of a WebSocket connection. Extends the ExecutionContext from the engine module.
 */
export interface WebSocketContext extends ExecutionContext {
    message?: WebSocketMessage;
    connection: WebSocketConnection;
    /**
     * The definition of the event that handles the message: its registered event, which is the name of the event, or the pattern of the
     * events that it handles when it is a regular expression, and its namespace.
     */
    definition: WebSocketEventDefinition;
}
