import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiExcludeMetadata } from '../metadata/openapi-exclude-metadata';

/**
 * Hides a route, or every route of a controller, from the OpenAPI document. The routes keep working.
 * @returns A decorator usable on a class or a method.
 */
export function OpenApiExclude(): ClassDecorator & MethodDecorator {
    return (target: object, propertyKey?: string | symbol) => {
        const metadata: OpenApiExcludeMetadata = { target: Metadata.normalizeTarget(target), propertyKey };
        if (propertyKey !== undefined) Metadata.define(MetadataKeys.OPENAPI_EXCLUDE, metadata, target, propertyKey);
        else Metadata.define(MetadataKeys.OPENAPI_EXCLUDE, metadata, target);
    };
}
