import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiPropertyMetadata } from '../metadata/openapi-property-metadata';
import { DistributiveOmit } from '../types/distributive-omit';
import { OpenApiDocumentGenerator } from '../document';

/**
 * Decorator for adding OpenAPI property metadata to class properties.
 * The properties of a parent class are inherited by its subclasses, and a subclass can redeclare one of them. The metadata of the parent class
 * is never changed by the decorators of its subclasses.
 * A property typed as `Date` is documented as a `string` with the `date-time` format, unless another format is given.
 * @param metadata The metadata for the OpenAPI property.
 * @returns A property decorator.
 */
export function OpenApiProperty(metadata?: DistributiveOmit<OpenApiPropertyMetadata, 'target' | 'propertyKey'>): PropertyDecorator {
    return (target, propertyKey) => {
        const inheritedMetadata = Metadata.get<OpenApiPropertyMetadata[]>(MetadataKeys.OPENAPI_PROPERTY, target) ?? [];
        const openApiPropertyMetadata = inheritedMetadata.filter((property) => property.propertyKey !== propertyKey);

        const normalizedTarget = Metadata.normalizeTarget(target);
        const format = OpenApiDocumentGenerator.extractFormatFromMetadata(normalizedTarget, propertyKey);
        const finalMetadata: OpenApiPropertyMetadata = {
            target: normalizedTarget,
            propertyKey: propertyKey,
            type: OpenApiDocumentGenerator.extractTypeFromMetadata(normalizedTarget, propertyKey),
            ...(format && (metadata?.type === undefined || metadata.type === 'string') ? { format } : {}),
            ...(metadata as any)
        };

        openApiPropertyMetadata.push(finalMetadata);
        Metadata.define(MetadataKeys.OPENAPI_PROPERTY, openApiPropertyMetadata, target);
    };
}
