import { ExecutionContext, Parameter } from '@axisparkjs/engine';
import type { Metadata } from '@grpc/grpc-js';
import type { GrpcMethodDefinition } from '../definitions/grpc-method-definition';
import { GrpcCall, GrpcCallback } from './grpc-call';
import { GrpcParameter } from './grpc-parameter';
import { GrpcResponse } from './grpc-response';

/**
 * Represents the context of a gRPC call. Extends the ExecutionContext from the engine module.
 *
 * Its `signal` is aborted with a `ClientDisconnectedError` when the client cancels the call or its deadline is exceeded.
 */
export interface GrpcContext extends ExecutionContext {
    /** The call of `@grpc/grpc-js`: unary, readable, writable or duplex, according to the kind of the method. */
    call: GrpcCall;
    /** The callback that answers unary and client streaming calls. Undefined for server and bidirectional streaming. */
    callback?: GrpcCallback;
    /** The definition of the method that handles the call. */
    definition: GrpcMethodDefinition;
    /** The metadata of the request. */
    metadata: Metadata;
    /** The peer of the call, such as `ipv4:127.0.0.1:52344`. */
    peer: string;
    /** The IP address of the client, parsed from the peer, or undefined when the peer has no IP address (such as a Unix socket). */
    remoteAddress: string | undefined;
    /** The request message. Only set for unary and server streaming methods. */
    request?: unknown;
    /** The outcome of the call, set when its result is processed. */
    response?: GrpcResponse;
}

/**
 * A parameter decorator for injecting the {@link GrpcContext} of the current call.
 * @returns A parameter decorator.
 */
export const GrpcContext = () => Parameter(GrpcParameter.Context);
