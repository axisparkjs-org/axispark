import { MetadataFromMethod } from '@axisparkjs/common';

/** The description of an operation, declared with `@OpenApiOperation()`. */
export interface OpenApiOperationMetadata extends MetadataFromMethod {
    /** A short summary of the operation. */
    summary?: string;
    /** A long description of the operation. CommonMark syntax can be used. */
    description?: string;
    /** The unique identifier of the operation. It replaces the generated one. */
    operationId?: string;
    /** Whether the operation is deprecated. */
    deprecated?: boolean;
    /** Additional external documentation of the operation. */
    externalDocs?: { url: string; description?: string };
}
