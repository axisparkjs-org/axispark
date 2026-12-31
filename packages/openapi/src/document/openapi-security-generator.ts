import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { RouteDefinition } from '@axisparkjs/http';
import { OpenApiSecurityMetadata } from '../metadata/openapi-security-metadata';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { OpenApiSecurityRequirement, OpenApiSecurityScheme } from '../types/openapi-security-scheme';

/** The security of one operation of the OpenAPI document. */
export interface OpenApiOperationSecurity {
    /** The security requirements of the operation, or `undefined` for a public operation. */
    security?: OpenApiSecurityRequirement[];
    /** The `401` and `403` responses of a secured operation, or an empty object. */
    responses: Record<string, { description: string }>;
}

/**
 * Generates the security schemes of the OpenAPI document and the security requirements of its operations. A route is secured when it, or its
 * controller, has the `@Secured()` metadata of `@axisparkjs/security`, read from `MetadataKeys.SECURED` so this package does not depend on it.
 */
export class OpenApiSecurityGenerator {
    constructor(private readonly options: OpenApiPluginOptions) {}

    /**
     * Returns the security schemes configured in the plugin options.
     * @returns The `components.securitySchemes` of the document, or `undefined` when no scheme is configured.
     */
    generateSchemes(): Record<string, OpenApiSecurityScheme> | undefined {
        const schemes = this.options.securitySchemes;
        return schemes && Object.keys(schemes).length > 0 ? schemes : undefined;
    }

    /**
     * Returns the security of the operation of a route.
     * @param route The route to document.
     * @returns The security requirements and the security responses of the operation.
     */
    generate(route: RouteDefinition): OpenApiOperationSecurity {
        const secured = Metadata.has(MetadataKeys.SECURED, route.target, route.propertyKey) || Metadata.has(MetadataKeys.SECURED, route.target);
        const declared =
            Metadata.get<OpenApiSecurityMetadata>(MetadataKeys.OPENAPI_SECURITY, route.target, route.propertyKey) ??
            Metadata.get<OpenApiSecurityMetadata>(MetadataKeys.OPENAPI_SECURITY, route.target);

        const security = declared ? declared.requirements : secured ? this.defaultSecurity() : undefined;
        const isPublic = declared !== undefined && declared.requirements.length === 0;
        const responses = secured && !isPublic && this.options.securedResponses !== false ? this.securedResponses() : {};

        return { security: security && (security.length > 0 || declared) ? security : undefined, responses };
    }

    private defaultSecurity(): OpenApiSecurityRequirement[] {
        if (this.options.defaultSecurity) return this.options.defaultSecurity;
        return Object.keys(this.options.securitySchemes ?? {}).map((name) => ({ [name]: [] }));
    }

    private securedResponses(): Record<string, { description: string }> {
        return {
            401: { description: 'Unauthorized' },
            403: { description: 'Forbidden' }
        };
    }
}
