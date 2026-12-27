import { MetadataFromMethod } from '@axisparkjs/common';

/**
 * The metadata stored by `@GrpcMethod()` on a method and in the list of its class.
 */
export interface GrpcMethodMetadata extends MetadataFromMethod {
    /** The name of the method in the service of the protos, such as `GetUser`. */
    name: string;
}
