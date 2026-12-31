import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiSecurityMetadata } from '../metadata/openapi-security-metadata';
import { OpenApiSecurityRequirement } from '../types/openapi-security-scheme';

/**
 * Sets the security requirements of the operations of a controller or a route, instead of the `defaultSecurity` of the plugin that the
 * routes protected with `@Secured()` get. The requirements of a method replace the requirements of its class.
 * `@OpenApiSecurity([])` documents the operation as public, for routes where the authentication is optional.
 * @param requirements The security requirements, which reference the schemes of the `securitySchemes` option.
 * @returns A decorator usable on a class or a method.
 *
 * @example
 * ```ts
 * @Controller('/reports')
 * @Secured({ policies: [SignedInPolicy] })
 * export class ReportsController {
 *     @Get('/export')
 *     @OpenApiSecurity([{ apiKey: [] }])
 *     export() {}
 * }
 * ```
 */
export function OpenApiSecurity(requirements: OpenApiSecurityRequirement[]): ClassDecorator & MethodDecorator {
    return (target: object, propertyKey?: string | symbol) => {
        const metadata: OpenApiSecurityMetadata = {
            target: Metadata.normalizeTarget(target),
            propertyKey,
            requirements
        };

        if (propertyKey !== undefined) Metadata.define(MetadataKeys.OPENAPI_SECURITY, metadata, target, propertyKey);
        else Metadata.define(MetadataKeys.OPENAPI_SECURITY, metadata, target);
    };
}
