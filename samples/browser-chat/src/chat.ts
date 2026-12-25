import { WebSocket, WebSocketConnection, WebSocketError, WebSocketEvent, WsConnection, WsData } from '@axisparkjs/websocket';

const ROOM = 'lobby';

@WebSocket('/chat')
export class ChatWebSocket {
    @WebSocketEvent('connection')
    public async onConnection(@WsConnection() connection: WebSocketConnection) {
        connection.join(ROOM);
        connection.emit('chat:welcome', { id: connection.id });
    }

    @WebSocketEvent('chat:send')
    public async onSend(@WsConnection() connection: WebSocketConnection, @WsData() data?: { text?: string }) {
        const text = data?.text?.trim();
        if (!text) throw new WebSocketError('The message is empty', 400);

        const message = { from: connection.id, text };
        connection.broadcast(ROOM, 'chat:message', message);
        return message;
    }

    @WebSocketEvent('chat:exit')
    public async onExit(@WsConnection() connection: WebSocketConnection) {
        connection.close(4000, 'See you soon');
    }
}
