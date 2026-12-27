import { ResultDefinition } from '@axisparkjs/engine';
import { status } from '@grpc/grpc-js';
import { GrpcContext } from '../../types';
import { GrpcError } from '../errors';
import { GrpcErrorSender } from './grpc-error-sender';
import { GrpcMetadataBuilder, GrpcMetadataInit } from './grpc-metadata-builder';
import { GrpcStreamWriter } from './grpc-stream-writer';

/**
 * Options of a successful gRPC result.
 */
export interface GrpcResultOptions {
    /** The metadata of the response, sent before the first message. */
    metadata?: GrpcMetadataInit;
    /** The trailers, sent with the status at the end of the call. */
    trailers?: GrpcMetadataInit;
}

/**
 * An abstract class for representing gRPC results. Processing a result answers the call and stores the response in the context.
 */
export abstract class GrpcResult<T = unknown> extends ResultDefinition<T> {
    public constructor(value: T, rc: number) {
        super(value, rc);
    }

    abstract process(context: GrpcContext): Promise<void>;
}

/**
 * A successful result. Unary and client streaming methods answer with the value as the response message (`undefined` and `null` are sent
 * as an empty message). Server and bidirectional streaming methods write every item of an `AsyncIterable` (such as an async generator), or
 * the value once when it is not iterable, and end the call.
 */
export class OkGrpcResult<T = unknown> extends GrpcResult<T> {
    public constructor(
        value: T,
        public readonly options: GrpcResultOptions = {}
    ) {
        super(value, status.OK);
    }

    public async process(context: GrpcContext): Promise<void> {
        if (context.call.cancelled) return;
        if (context.definition.responseStream) {
            await new GrpcStreamWriter(context, this.options).write(this.value);
            return;
        }

        const metadata = GrpcMetadataBuilder.build(this.options.metadata);
        if (metadata) context.call.sendMetadata(metadata);
        context.callback?.(null, this.value ?? {}, GrpcMetadataBuilder.build(this.options.trailers));
        context.response = { code: status.OK };
    }
}

/**
 * A result for errors: it answers the call with the status code and the message of the error, and its metadata as trailers.
 */
export class ErrorGrpcResult extends GrpcResult<GrpcError> {
    public constructor(error: GrpcError) {
        super(error, error.code);
    }

    public async process(context: GrpcContext): Promise<void> {
        GrpcErrorSender.send(context, this.value);
    }
}
