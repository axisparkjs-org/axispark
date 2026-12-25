import { MetadataFromMethod } from '@axisparkjs/common';
import { OpenApiObjectMetadata } from './openapi-object-metadata';

export type OptionalType<T> = T extends { type: infer Type } ? Omit<T, 'type'> & { type?: Type } : T;

/**
 * The metadata of a response declared with `@OpenApiResponse()`. Without `statusCode`, it only sets the schema of the default success
 * response of the route.
 */
export type OpenApiResponseMetadata = OptionalType<OpenApiObjectMetadata> & {
    statusCode?: number | 'default';
} & MetadataFromMethod;
