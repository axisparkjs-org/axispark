import { status } from '@grpc/grpc-js';
import { GrpcError, GrpcErrorOptions } from './grpc-error';

/**
 * A gRPC error with the status `CANCELLED`: the operation was cancelled, typically by the caller.
 */
export class GrpcCancelledError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.CANCELLED, options);
    }
}

/**
 * A gRPC error with the status `UNKNOWN`: an unknown error occurred.
 */
export class GrpcUnknownError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.UNKNOWN, options);
    }
}

/**
 * A gRPC error with the status `INVALID_ARGUMENT`: the client specified an invalid argument.
 */
export class GrpcInvalidArgumentError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.INVALID_ARGUMENT, options);
    }
}

/**
 * A gRPC error with the status `DEADLINE_EXCEEDED`: the deadline expired before the operation could complete.
 */
export class GrpcDeadlineExceededError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.DEADLINE_EXCEEDED, options);
    }
}

/**
 * A gRPC error with the status `NOT_FOUND`: a requested entity was not found.
 */
export class GrpcNotFoundError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.NOT_FOUND, options);
    }
}

/**
 * A gRPC error with the status `ALREADY_EXISTS`: the entity that a client attempted to create already exists.
 */
export class GrpcAlreadyExistsError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.ALREADY_EXISTS, options);
    }
}

/**
 * A gRPC error with the status `PERMISSION_DENIED`: the caller does not have permission to execute the operation.
 */
export class GrpcPermissionDeniedError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.PERMISSION_DENIED, options);
    }
}

/**
 * A gRPC error with the status `RESOURCE_EXHAUSTED`: a resource has been exhausted, such as a rate limit.
 */
export class GrpcResourceExhaustedError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.RESOURCE_EXHAUSTED, options);
    }
}

/**
 * A gRPC error with the status `FAILED_PRECONDITION`: the system is not in a state required for the operation.
 */
export class GrpcFailedPreconditionError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.FAILED_PRECONDITION, options);
    }
}

/**
 * A gRPC error with the status `ABORTED`: the operation was aborted, typically due to a concurrency issue.
 */
export class GrpcAbortedError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.ABORTED, options);
    }
}

/**
 * A gRPC error with the status `OUT_OF_RANGE`: the operation was attempted past the valid range.
 */
export class GrpcOutOfRangeError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.OUT_OF_RANGE, options);
    }
}

/**
 * A gRPC error with the status `UNIMPLEMENTED`: the operation is not implemented or supported.
 */
export class GrpcUnimplementedError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.UNIMPLEMENTED, options);
    }
}

/**
 * A gRPC error with the status `INTERNAL`: an internal error occurred.
 */
export class GrpcInternalError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.INTERNAL, options);
    }
}

/**
 * A gRPC error with the status `UNAVAILABLE`: the service is currently unavailable.
 */
export class GrpcUnavailableError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.UNAVAILABLE, options);
    }
}

/**
 * A gRPC error with the status `DATA_LOSS`: unrecoverable data loss or corruption occurred.
 */
export class GrpcDataLossError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.DATA_LOSS, options);
    }
}

/**
 * A gRPC error with the status `UNAUTHENTICATED`: the request does not have valid authentication credentials.
 */
export class GrpcUnauthenticatedError extends GrpcError {
    public constructor(message: string, options?: GrpcErrorOptions) {
        super(message, status.UNAUTHENTICATED, options);
    }
}
