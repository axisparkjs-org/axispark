import { AsyncApiChannel, AsyncApiMessage, AsyncApiSend } from '@axisparkjs/asyncapi';
import { WebSocket, WebSocketConnection, WebSocketError, WebSocketEvent, WsConnection, WsData } from '@axisparkjs/websocket';
import { ChatMessage, SendMessage, Welcome } from './messages';

const ROOM = 'lobby';

@WebSocket('/chat')
@AsyncApiChannel({ title: 'Chat', description: 'The chat room: every connection joins the lobby.' })
@AsyncApiSend('chat:welcome', { payload: Welcome, summary: 'Greets a new connection' })
export class ChatWebSocket {
    @WebSocketEvent('connection')
    public async onConnection(@WsConnection() connection: WebSocketConnection) {
        connection.join(ROOM);
        connection.emit('chat:welcome', { id: connection.id });
    }

    // The payload is the type of the @WsData() parameter; the reply is the acknowledgement.
    @WebSocketEvent('chat:send')
    @AsyncApiMessage({ reply: ChatMessage, summary: 'Sends a message to the room' })
    @AsyncApiSend('chat:message', { payload: ChatMessage, summary: 'A message of another connection of the room' })
    public async onSend(@WsConnection() connection: WebSocketConnection, @WsData() data: SendMessage): Promise<ChatMessage> {
        const text = data?.text?.trim();
        if (!text) throw new WebSocketError('The message is empty', 400);

        const message = { from: connection.id, text };
        connection.broadcast(ROOM, 'chat:message', message);
        return message;
    }

    @WebSocketEvent('chat:exit')
    @AsyncApiMessage({ summary: 'Leaves the chat' })
    public async onExit(@WsConnection() connection: WebSocketConnection) {
        connection.close(4000, 'See you soon');
    }
}
