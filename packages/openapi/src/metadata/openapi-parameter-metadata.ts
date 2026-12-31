import { MetadataFromMethod } from '@axisparkjs/common';
import { OpenApiObjectMetadata } from './openapi-object-metadata';
import { OptionalType } from './openapi-response-metadata';
import { OpenApiExample } from '../types/openapi-example';

/** The location of a parameter of an operation. */
export type OpenApiParameterLocation = 'path' | 'query' | 'header' | 'cookie';

/**
 * The options of a parameter declared with `@OpenApiParam()`, `@OpenApiQuery()`, `@OpenApiHeader()` or `@OpenApiCookie()`. `description`,
 * `required`, `deprecated`, `example` and `examples` describe the parameter; the other options describe its schema, and `type` can be
 * omitted to keep the type inferred from the signature of the method.
 */
export type OpenApiParameterOptions = OptionalType<OpenApiObjectMetadata> & {
    /** The name of the parameter. A parameter of the signature with the same name and location is completed instead of added. */
    name: string;
    /** Whether the parameter is deprecated. */
    deprecated?: boolean;
    /** Named examples of the parameter. */
    examples?: Record<string, OpenApiExample>;
};

/** The metadata of a parameter declared with the OpenAPI parameter decorators. */
export type OpenApiParameterMetadata = OpenApiParameterOptions & { in: OpenApiParameterLocation } & MetadataFromMethod;
