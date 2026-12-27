import { GraphQLRequestError, GraphQLRequestErrorOptions } from './graphql-request-error';

/**
 * An error with the code `BAD_USER_INPUT`: the arguments of the field are not valid.
 */
export class GraphQLBadUserInputError extends GraphQLRequestError {
    public constructor(message: string, options?: GraphQLRequestErrorOptions) {
        super(message, 'BAD_USER_INPUT', options);
    }
}

/**
 * An error with the code `UNAUTHENTICATED`: the request has no valid credentials.
 */
export class GraphQLUnauthenticatedError extends GraphQLRequestError {
    public constructor(message: string, options?: GraphQLRequestErrorOptions) {
        super(message, 'UNAUTHENTICATED', options);
    }
}

/**
 * An error with the code `FORBIDDEN`: the client is not allowed to resolve the field.
 */
export class GraphQLForbiddenError extends GraphQLRequestError {
    public constructor(message: string, options?: GraphQLRequestErrorOptions) {
        super(message, 'FORBIDDEN', options);
    }
}

/**
 * An error with the code `NOT_FOUND`: a requested entity was not found.
 */
export class GraphQLNotFoundError extends GraphQLRequestError {
    public constructor(message: string, options?: GraphQLRequestErrorOptions) {
        super(message, 'NOT_FOUND', options);
    }
}

/**
 * An error with the code `TIMEOUT`: the field exceeded its timeout.
 */
export class GraphQLTimeoutError extends GraphQLRequestError {
    public constructor(message: string, options?: GraphQLRequestErrorOptions) {
        super(message, 'TIMEOUT', options);
    }
}

/**
 * An error with the code `RATE_LIMITED` and the extension `retryAfterMs`: the client exceeded the rate limit of the field.
 */
export class GraphQLRateLimitedError extends GraphQLRequestError {
    public constructor(
        message: string,
        public readonly retryAfterMs: number,
        options?: GraphQLRequestErrorOptions
    ) {
        super(message, 'RATE_LIMITED', { ...options, extensions: { ...options?.extensions, retryAfterMs } });
    }
}

/**
 * An error with the code `INTERNAL_SERVER_ERROR`: an unexpected error.
 */
export class GraphQLInternalError extends GraphQLRequestError {
    public constructor(message: string, options?: GraphQLRequestErrorOptions) {
        super(message, 'INTERNAL_SERVER_ERROR', options);
    }
}
