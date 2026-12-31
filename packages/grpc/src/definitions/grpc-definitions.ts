import type { PackageDefinition } from '@grpc/proto-loader';
import { GrpcMethodDefinition } from './grpc-method-definition';

/**
 * The gRPC definitions of the application: the package definition loaded from the protos and the methods implemented by the handlers.
 */
export interface GrpcDefinitions {
    /** The definitions of the protos, as loaded by `@grpc/proto-loader`. */
    packageDefinition: PackageDefinition;
    /** The methods implemented by the classes decorated with `@GrpcService()`. */
    methods: GrpcMethodDefinition[];
}
