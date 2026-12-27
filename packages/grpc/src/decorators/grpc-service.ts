import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { Constructable } from '@axisparkjs/di';
import { GrpcServiceMetadata } from '../metadata';

/**
 * A class decorator that implements a service of the protos with the methods decorated with `@GrpcMethod()`. The class is resolved
 * through the dependency injection container. Several classes can implement the same service, as long as their methods do not overlap.
 * @param name The fully qualified name of the service, with its package, such as `users.v1.UserService`.
 * @returns A class decorator.
 */
export function GrpcService(name: string): ClassDecorator {
    return (target) => {
        const metadata: GrpcServiceMetadata = { target: Metadata.normalizeTarget(target), name };
        Constructable(MetadataKeys.INJECTABLE)(target);
        Metadata.define(MetadataKeys.GRPC_SERVICE, metadata, target);
    };
}
