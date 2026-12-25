import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { AsyncApiMessageDescription, AsyncApiSendMetadata } from '../metadata/asyncapi-message-metadata';

/**
 * Describes a message that the application sends to the clients of a `@WebSocket()` class, with `emit()` or `broadcast()`. It can be
 * repeated, and used on the class or on the handler that sends the message.
 *
 * ```typescript
 * @WebSocketEvent('chat:send')
 * @AsyncApiSend('chat:message', { payload: ChatMessage, summary: 'A message of another member of the room' })
 * onSend(@WsConnection() connection: WebSocketConnection, @WsData() data: SendMessage) {}
 * ```
 * @param event The name of the event.
 * @param metadata The payload and the description of the message.
 * @returns A class and method decorator.
 */
export function AsyncApiSend(event: string, metadata: AsyncApiMessageDescription = {}): ClassDecorator & MethodDecorator {
    return (target: object) => {
        const normalizedTarget = Metadata.normalizeTarget(target);
        const sends = [...(Metadata.get<AsyncApiSendMetadata[]>(MetadataKeys.ASYNCAPI_SEND, normalizedTarget, undefined, false) ?? [])];
        sends.push({ ...metadata, target: normalizedTarget, event });
        Metadata.define(MetadataKeys.ASYNCAPI_SEND, sends, normalizedTarget, undefined, false);
    };
}
