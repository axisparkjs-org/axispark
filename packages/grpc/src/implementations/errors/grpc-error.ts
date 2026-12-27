import { status } from '@grpc/grpc-js';

/**
 * Options of a {@link GrpcError}.
 */
export interface GrpcErrorOptions {
    /** Metadata sent to the client in the trailers of the status, such as `{ 'retry-after-ms': '750' }`. */
    metadata?: Record<string, string>;
    /** The error that caused this one. It is not sent to the client. */
    cause?: unknown;
}

/**
 * A base class for gRPC errors. A handler that throws it answers the call with its status code, its message as the status details and
 * its metadata as trailers. Every status code has its own subclass, such as `GrpcNotFoundError`.
 */
export class GrpcError extends Error {
    /**
     * @param message The details of the status sent to the client.
     * @param code The status code of the error.
     * @param options The trailers and the cause of the error.
     */
    public constructor(
        message: string,
        public readonly code: status,
        public readonly options?: GrpcErrorOptions
    ) {
        super(message, options?.cause === undefined ? undefined : { cause: options.cause });
        this.name = this.constructor.name;
    }

    /**
     * The metadata sent in the trailers of the status.
     */
    public get metadata(): Record<string, string> | undefined {
        return this.options?.metadata;
    }
}
