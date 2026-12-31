/**
 * The JSON envelope of the messages. The standard WebSocket protocol has no event names or acknowledgements, so they are sent in it.
 */
export interface WsEnvelope {
    /** The name of the event. It is `ack` in the acknowledgements sent by the server. */
    event: string;
    /** The payload of the event. */
    data?: unknown;
    /** The identifier chosen by the client to receive an acknowledgement, which is sent with the same `id`. */
    id?: string | number;
}
