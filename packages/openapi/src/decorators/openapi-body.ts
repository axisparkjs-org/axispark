import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiBodyMetadata, OpenApiBodyOptions } from '../metadata/openapi-body-metadata';

/**
 * Describes the request body of a route: its schema, description, media types and examples. Without `type`, the schema is the one of the
 * `@Body()` parameter.
 * @param options The description of the request body.
 * @returns A method decorator.
 *
 * @example
 * ```ts
 * @Post()
 * @OpenApiBody({ type: Todo, description: 'The todo to create', examples: { simple: { value: { task: 'Write the docs' } } } })
 * create(@Body() todo: Todo) {}
 * ```
 */
export function OpenApiBody(options: OpenApiBodyOptions = {}): MethodDecorator {
    return (target, propertyKey) => {
        const metadata = { ...(options as object), target: Metadata.normalizeTarget(target), propertyKey } as OpenApiBodyMetadata;
        Metadata.define(MetadataKeys.OPENAPI_BODY, metadata, target, propertyKey);
    };
}
