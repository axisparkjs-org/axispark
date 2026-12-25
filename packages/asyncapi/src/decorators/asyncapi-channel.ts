import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { AsyncApiChannelMetadata } from '../metadata/asyncapi-channel-metadata';

/**
 * Describes the channel of a `@WebSocket()` class in the AsyncAPI document.
 * @param metadata The title, summary and description of the channel.
 * @returns A class decorator.
 */
export function AsyncApiChannel(metadata: Omit<AsyncApiChannelMetadata, 'target'>): ClassDecorator {
    return (target) => {
        Metadata.define(MetadataKeys.ASYNCAPI_CHANNEL, { ...metadata, target: Metadata.normalizeTarget(target) }, target);
    };
}
