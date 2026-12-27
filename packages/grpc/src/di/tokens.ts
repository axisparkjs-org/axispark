import { InjectionToken } from '@axisparkjs/di';

/**
 * An injection token for the gRPC plugin options.
 */
export const GRPC_OPTIONS = new InjectionToken('GRPC_OPTIONS');
/**
 * An injection token for the gRPC logger.
 */
export const GRPC_LOGGER = new InjectionToken('GRPC_LOGGER');
/**
 * An injection token for the gRPC definitions generated from the protos and the scanned classes.
 */
export const GRPC_DEFINITIONS = new InjectionToken('GRPC_DEFINITIONS');
/**
 * An injection token for the `GrpcServer` of the plugin.
 */
export const GRPC_SERVER = new InjectionToken('GRPC_SERVER');
