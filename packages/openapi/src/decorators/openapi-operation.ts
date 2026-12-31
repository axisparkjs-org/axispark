import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiOperationMetadata } from '../metadata/openapi-operation-metadata';

/**
 * Describes the operation of a route: its summary, description, operation id, external documentation and whether it is deprecated.
 * @param metadata The description of the operation.
 * @returns A method decorator.
 *
 * @example
 * ```ts
 * @Get(':id')
 * @OpenApiOperation({ summary: 'Find a todo', description: 'Returns a todo by id' })
 * find(@Path('id') id: string) {}
 * ```
 */
export function OpenApiOperation(metadata: Omit<OpenApiOperationMetadata, 'target' | 'propertyKey'>): MethodDecorator {
    return (target, propertyKey) => {
        const finalMetadata: OpenApiOperationMetadata = { target: Metadata.normalizeTarget(target), propertyKey, ...metadata };
        Metadata.define(MetadataKeys.OPENAPI_OPERATION, finalMetadata, target, propertyKey);
    };
}
