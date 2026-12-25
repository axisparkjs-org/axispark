import { WebSocketPluginOptions } from '@axisparkjs/websocket';

/**
 * The options of the WebSocket plugin with the `ws` adapter. The `connectTimeout` and `serveClient` options are not available, because they
 * only make sense for Socket.IO.
 */
export interface WsWebSocketPluginOptions extends Omit<WebSocketPluginOptions, 'connectTimeout' | 'serveClient'> {
    /**
     * The maximum size of a message in bytes. A connection that sends a bigger one is closed with the code `1009`. Defaults to 1 MiB.
     */
    maxPayload?: number;
    /**
     * The milliseconds between the pings sent to each connection. A connection that has not answered a ping when the next one is due is
     * closed. Defaults to 30000, and `0` disables the heartbeat.
     */
    heartbeatInterval?: number;
    /**
     * Whether to compress the messages with the `permessage-deflate` extension, when the client supports it. Defaults to `false`, because
     * the compression increases the CPU and memory used by each connection.
     */
    perMessageDeflate?: boolean;
}
