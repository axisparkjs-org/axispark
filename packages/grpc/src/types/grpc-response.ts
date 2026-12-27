import type { status } from '@grpc/grpc-js';

/**
 * The outcome of a gRPC call, set in the context when its result is processed.
 */
export interface GrpcResponse {
    /** The status code sent to the client. */
    code: status;
    /** The details of the status, for the errors. */
    message?: string;
}
