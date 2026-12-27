import { GrpcError } from '../errors';
import { ErrorGrpcResult, GrpcResultOptions, OkGrpcResult } from './grpc-result';

/**
 * A static class for creating gRPC results.
 */
export class GrpcResultsStatic {
    /**
     * Creates a successful result.
     * @param value The response message, or an `AsyncIterable` of messages for streaming responses.
     * @param options The metadata of the response, sent before the first message, and the trailers, sent at the end.
     */
    public Ok(value: unknown, options?: GrpcResultOptions) {
        return new OkGrpcResult(value, options);
    }
    /**
     * Creates an error result.
     * @param error The error, whose code is the status of the call.
     */
    public Error(error: GrpcError) {
        return new ErrorGrpcResult(error);
    }
}

/**
 * A singleton instance of GrpcResultsStatic for creating gRPC results.
 */
export const GrpcResults = new GrpcResultsStatic();
