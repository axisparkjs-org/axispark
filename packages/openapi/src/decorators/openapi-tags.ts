import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiTagsMetadata } from '../metadata/openapi-tags-metadata';

/**
 * Sets the tags of the operations of a controller or a route, which documentation tools use to group the operations. The tags of a method
 * are added to the tags of its class. Without tags, an operation gets the name of its controller without the `Controller` suffix.
 * @param tags The tags.
 * @returns A decorator usable on a class or a method.
 */
export function OpenApiTags(...tags: string[]): ClassDecorator & MethodDecorator {
    return (target: object, propertyKey?: string | symbol) => {
        const metadata: OpenApiTagsMetadata = { target: Metadata.normalizeTarget(target), propertyKey, tags };
        if (propertyKey !== undefined) Metadata.define(MetadataKeys.OPENAPI_TAGS, metadata, target, propertyKey);
        else Metadata.define(MetadataKeys.OPENAPI_TAGS, metadata, target);
    };
}
