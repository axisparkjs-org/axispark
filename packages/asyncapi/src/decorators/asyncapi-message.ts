import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { AsyncApiMessageMetadata } from '../metadata/asyncapi-message-metadata';

/**
 * Describes the message that a `@WebSocketEvent()` handler receives and its acknowledgement. Without `payload`, the type of the
 * `@WsData()` parameter is used when it is a class.
 *
 * ```typescript
 * @WebSocketEvent('chat:send')
 * @AsyncApiMessage({ payload: SendMessage, reply: ChatMessage, summary: 'Sends a message to the room' })
 * onSend(@WsData() data: SendMessage): ChatMessage {}
 * ```
 * @param metadata The payload, the reply and the description of the message.
 * @returns A method decorator.
 */
export function AsyncApiMessage(metadata: Omit<AsyncApiMessageMetadata, 'target' | 'propertyKey'> = {}): MethodDecorator {
    return (target, propertyKey) => {
        const finalMetadata: AsyncApiMessageMetadata = { ...metadata, target: Metadata.normalizeTarget(target), propertyKey };
        Metadata.define(MetadataKeys.ASYNCAPI_MESSAGE, finalMetadata, target, propertyKey);
    };
}
