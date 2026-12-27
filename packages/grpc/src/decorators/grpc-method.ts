import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { GrpcMethodMetadata } from '../metadata';

/**
 * A method decorator that implements a method of the service of its `@GrpcService()` class. The kind of the method (unary, server
 * streaming, client streaming or bidirectional streaming) is read from the protos.
 * @param name The name of the method in the protos. Defaults to the PascalCase of the method name: `getUser` implements `GetUser`.
 * @returns A method decorator.
 */
export function GrpcMethod(name?: string): MethodDecorator {
    return (target, propertyKey) => {
        const methods = Metadata.get<GrpcMethodMetadata[]>(MetadataKeys.GRPC_METHOD, target) ?? [];
        const property = String(propertyKey);
        const pascalCase = property
            .split(/[_-]/)
            .filter((word) => word !== '')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join('');

        const metadata: GrpcMethodMetadata = { target: Metadata.normalizeTarget(target), propertyKey, name: name ?? pascalCase };
        methods.push(metadata);

        Metadata.define(MetadataKeys.GRPC_METHOD, methods, target);
        Metadata.define(MetadataKeys.GRPC_METHOD, metadata, target, propertyKey);
    };
}
