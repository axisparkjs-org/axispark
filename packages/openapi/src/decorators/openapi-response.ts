import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiResponseMetadata } from '../metadata/openapi-response-metadata';
import { DistributiveOmit } from '../types/distributive-omit';

/**
 * Decorator for adding OpenAPI response metadata to class methods.
 * Without `statusCode`, it only sets the schema of the default success response of the route: the status code of `@HttpCode()`, or the
 * default one of the HTTP method.
 *
 * The responses of a method are inherited by the same method of a subclass, and the decorators of the subclass never change the metadata of the
 * parent class.
 * @param metadata The metadata for the OpenAPI response.
 * @returns A method decorator.
 */
export function OpenApiResponse(
    metadata: DistributiveOmit<OpenApiResponseMetadata, 'target' | 'propertyKey'> | NonNullable<OpenApiResponseMetadata['statusCode']>
): MethodDecorator {
    return (target, propertyKey) => {
        const openApiResponseMetadata = [...(Metadata.get<OpenApiResponseMetadata[]>(MetadataKeys.OPENAPI_RESPONSE, target, propertyKey) ?? [])];

        const finalMetadata: OpenApiResponseMetadata = {
            target: Metadata.normalizeTarget(target),
            propertyKey: propertyKey,
            ...((typeof metadata === 'number' || metadata === 'default' ? {} : metadata) as any),
            statusCode: typeof metadata === 'number' || metadata === 'default' ? metadata : metadata.statusCode
        };

        openApiResponseMetadata.push(finalMetadata);
        Metadata.define(MetadataKeys.OPENAPI_RESPONSE, openApiResponseMetadata, target, propertyKey);
    };
}

/**
 * Decorator for adding a default OpenAPI response metadata to class methods.
 * @param data The metadata for the default OpenAPI response.
 * @returns A method decorator.
 */
export const OpenApiDefaultResponse = (data: DistributiveOmit<OpenApiResponseMetadata, 'statusCode'>) => OpenApiResponse({ ...data, statusCode: 'default' });
