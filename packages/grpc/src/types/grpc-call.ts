import { Parameter } from '@axisparkjs/engine';
import type { ServerDuplexStream, ServerReadableStream, ServerUnaryCall, ServerWritableStream, sendUnaryData } from '@grpc/grpc-js';
import { GrpcParameter } from './grpc-parameter';

/**
 * The call object of `@grpc/grpc-js` of any kind of method: unary, client streaming (readable), server streaming (writable) or
 * bidirectional streaming (duplex).
 */
export type GrpcCall =
    ServerUnaryCall<unknown, unknown> | ServerReadableStream<unknown, unknown> | ServerWritableStream<unknown, unknown> | ServerDuplexStream<unknown, unknown>;

/**
 * The callback that answers a unary or client streaming call.
 */
export type GrpcCallback = sendUnaryData<unknown>;

/**
 * A parameter decorator for injecting the call object of `@grpc/grpc-js`.
 * @returns A parameter decorator.
 */
export const GrpcCall = () => Parameter(GrpcParameter.Call);
