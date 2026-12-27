import { ExecutionTimeoutError, PipeStepError } from '@axisparkjs/engine';
import { status } from '@grpc/grpc-js';
import { GrpcError } from './grpc-error';

/** The gRPC status of the errors with a numeric HTTP `status`, such as the errors of `@axisparkjs/http`. */
const HTTP_STATUSES = new Map<number, status>([
    [400, status.INVALID_ARGUMENT],
    [401, status.UNAUTHENTICATED],
    [403, status.PERMISSION_DENIED],
    [404, status.NOT_FOUND],
    [409, status.ALREADY_EXISTS],
    [412, status.FAILED_PRECONDITION],
    [429, status.RESOURCE_EXHAUSTED],
    [501, status.UNIMPLEMENTED],
    [503, status.UNAVAILABLE]
]);

/** The message of the errors that are masked. */
const MASKED_MESSAGE = 'Internal server error';

/**
 * A static class that converts any error into a {@link GrpcError}, so it can be sent to the client as a gRPC status:
 *
 * - `GrpcError`: as it is.
 * - `PipeStepError`, such as the validation errors of `ValidateSchema()`: `INVALID_ARGUMENT`.
 * - `AuthenticationError` and `AuthorizationError` of `@axisparkjs/security`: `UNAUTHENTICATED` and `PERMISSION_DENIED`.
 * - `ExecutionTimeoutError`: `DEADLINE_EXCEEDED`.
 * - An error with a numeric HTTP `status` (400, 401, 403, 404, 409, 412, 429, 501 or 503): its gRPC equivalent.
 * - Any other error: `INTERNAL`, with the message `Internal server error` while `maskErrors` is enabled.
 */
export class GrpcErrorMapperStatic {
    private maskErrors = true;

    /**
     * Configures the mapper. The `GrpcPlugin` calls it when it is registered.
     * @param options Whether the message of the unknown errors is hidden from the clients. Defaults to true.
     */
    public configure(options: { maskErrors?: boolean }): void {
        this.maskErrors = options.maskErrors ?? true;
    }

    /**
     * Converts an error into a gRPC error.
     * @param error The error to convert.
     * @returns The gRPC error, which is the error itself when it already is one.
     */
    public map(error: unknown): GrpcError {
        if (error instanceof GrpcError) return error;
        if (!(error instanceof Error)) return new GrpcError(this.maskErrors ? MASKED_MESSAGE : String(error), status.INTERNAL, { cause: error });

        const code = this.codeOf(error);
        if (code !== undefined) return new GrpcError(error.message, code, { cause: error });
        return new GrpcError(this.maskErrors ? MASKED_MESSAGE : error.message, status.INTERNAL, { cause: error });
    }

    private codeOf(error: Error): status | undefined {
        if (error instanceof PipeStepError) return status.INVALID_ARGUMENT;
        if (error.name === 'AuthenticationError') return status.UNAUTHENTICATED;
        if (error.name === 'AuthorizationError') return status.PERMISSION_DENIED;
        if (error instanceof ExecutionTimeoutError) return status.DEADLINE_EXCEEDED;

        const httpStatus = (error as { status?: unknown }).status;
        return typeof httpStatus === 'number' ? HTTP_STATUSES.get(httpStatus) : undefined;
    }
}

/**
 * A singleton instance of GrpcErrorMapperStatic.
 */
export const GrpcErrorMapper = new GrpcErrorMapperStatic();
