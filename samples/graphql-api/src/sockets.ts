import { WebSocket, WebSocketEvent, WsData } from '@axisparkjs/websocket';

/** A WebSocket gateway served by the WebSocket plugin next to the GraphQL subscriptions. */
@WebSocket()
export class EchoWebSocket {
    @WebSocketEvent('echo')
    public async onEcho(@WsData() data: unknown) {
        return data;
    }
}
