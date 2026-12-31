import { GrpcCall, GrpcCallback } from '../types';

/**
 * A function that runs a gRPC call through the execution engine and answers it.
 * @param call The call of `@grpc/grpc-js`.
 * @param callback The callback of unary and client streaming calls.
 */
export type GrpcHandler = (call: GrpcCall, callback?: GrpcCallback) => Promise<void>;
