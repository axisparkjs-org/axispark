import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { WebSocketEventMetadata } from '../metadata';

/**
 * A decorator for defining a WebSocket event.
 * @param event The exact name or regular expression for the WebSocket event.
 * @returns A method decorator.
 */
export function WebSocketEvent(event: string | RegExp): MethodDecorator {
    return (target, propertyKey) => {
        const metadata: WebSocketEventMetadata = {
            target: Metadata.normalizeTarget(target),
            propertyKey,
            event
        };

        Metadata.append(MetadataKeys.WEBSOCKET_EVENT, metadata, target, undefined, (inherited) => inherited.propertyKey === propertyKey);
        Metadata.define(MetadataKeys.WEBSOCKET_EVENT, metadata, target, propertyKey);
    };
}
