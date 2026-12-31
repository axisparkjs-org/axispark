import { MetadataFromClass } from '@axisparkjs/common';

/**
 * The metadata stored by `@GrpcService()` on a class.
 */
export interface GrpcServiceMetadata extends MetadataFromClass {
    /** The fully qualified name of the service in the protos, such as `users.v1.UserService`. */
    name: string;
}
