import { WebSocketMessage } from '@axisparkjs/websocket';
import { WsEnvelope } from './ws-envelope';

/**
 * A message received by the `ws` adapter.
 */
export class WsWebSocketMessage implements WebSocketMessage<any> {
    /** Sends the acknowledgement of the message. It is undefined when the message has no `id`, and only the first call sends it. */
    public readonly ack?: (response?: unknown) => void;

    /**
     * @param envelope The envelope of the message.
     * @param raw The text of the message, as it was received.
     * @param reply Sends an envelope to the client that sent the message.
     */
    constructor(
        private readonly envelope: WsEnvelope,
        public readonly raw: string,
        reply: (envelope: WsEnvelope) => void
    ) {
        const { id } = envelope;
        if (id === undefined) return;

        let sent = false;
        this.ack = (data) => {
            if (sent) return;
            sent = true;
            reply({ event: 'ack', id, data });
        };
    }

    get event(): string {
        return this.envelope.event;
    }

    get data(): any {
        return this.envelope.data;
    }

    /**
     * Parses the text of a message.
     * @param raw The text of the message.
     * @returns The envelope, or undefined when the text is not valid JSON or has no `event`. An `id` that is not a string or a number is ignored.
     */
    static parse(raw: string): WsEnvelope | undefined {
        let value: Partial<WsEnvelope> | null;
        try {
            value = JSON.parse(raw);
        } catch {
            return undefined;
        }
        if (typeof value?.event !== 'string' || value.event === '') return undefined;

        const { event, data, id } = value;
        return { event, data, id: typeof id === 'string' || typeof id === 'number' ? id : undefined };
    }
}
