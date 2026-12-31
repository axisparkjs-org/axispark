import { MetadataFromClassOrMethod } from '@axisparkjs/common';
import { OpenApiSecurityRequirement } from '../types/openapi-security-scheme';

/** The security requirements declared with `@OpenApiSecurity()` on a controller or a route. */
export interface OpenApiSecurityMetadata extends MetadataFromClassOrMethod {
    /** The security requirements of the operation. An empty list documents the operation as public. */
    requirements: OpenApiSecurityRequirement[];
}
