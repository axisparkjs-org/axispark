import { MetadataFromMethod } from '@axisparkjs/common';
import { OpenApiObjectMetadata } from './openapi-object-metadata';
import { OptionalType } from './openapi-response-metadata';
import { OpenApiExample } from '../types/openapi-example';

/**
 * The options of the request body declared with `@OpenApiBody()`. `description`, `required`, `contentType` and `examples` describe the
 * body; the other options describe its schema, and `type` can be omitted to keep the type of the `@Body()` parameter.
 */
export type OpenApiBodyOptions = OptionalType<OpenApiObjectMetadata> & {
    /** The media types of the body. Defaults to `application/json`. */
    contentType?: string | string[];
    /** Named examples of the body. */
    examples?: Record<string, OpenApiExample>;
};

/** The metadata of the request body declared with `@OpenApiBody()`. */
export type OpenApiBodyMetadata = OpenApiBodyOptions & MetadataFromMethod;
