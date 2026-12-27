import { ExecutionTimeoutError, PipeStepError } from '@axisparkjs/engine';
import { GraphQLError } from 'graphql';
import { GraphQLRequestError } from './graphql-request-error';

/** The codes of the errors with a numeric HTTP `status`, such as the errors of `@axisparkjs/http`. */
const HTTP_CODES = new Map<number, string>([
    [400, 'BAD_USER_INPUT'],
    [401, 'UNAUTHENTICATED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [429, 'RATE_LIMITED']
]);

/** The message of the errors that are masked. */
const MASKED_MESSAGE = 'Internal server error';

/**
 * A static class that converts any error into a {@link GraphQLRequestError}, and into the `GraphQLError` added to the response:
 *
 * - `GraphQLRequestError`: as it is.
 * - `PipeStepError`, such as the validation errors of `ValidateSchema()`: `BAD_USER_INPUT`.
 * - `AuthenticationError` and `AuthorizationError` of `@axisparkjs/security`: `UNAUTHENTICATED` and `FORBIDDEN`.
 * - `ExecutionTimeoutError`: `TIMEOUT`.
 * - An error with a numeric HTTP `status` (400, 401, 403, 404 or 429): its GraphQL equivalent.
 * - Any other error: `INTERNAL_SERVER_ERROR`, with the message `Internal server error` while `maskErrors` is enabled.
 */
export class GraphQLErrorMapperStatic {
    private maskErrors = true;

    /**
     * Configures the mapper. The `GraphQLPlugin` calls it when it is registered.
     * @param options Whether the message of the unknown errors is hidden from the clients. Defaults to true.
     */
    public configure(options: { maskErrors?: boolean }): void {
        this.maskErrors = options.maskErrors ?? true;
    }

    /**
     * Converts an error into a GraphQL request error.
     * @param error The error to convert.
     * @returns The GraphQL request error, which is the error itself when it already is one.
     */
    public map(error: unknown): GraphQLRequestError {
        if (error instanceof GraphQLRequestError) return error;
        if (!(error instanceof Error))
            return new GraphQLRequestError(this.maskErrors ? MASKED_MESSAGE : String(error), 'INTERNAL_SERVER_ERROR', { cause: error });

        const code = this.codeOf(error);
        if (code !== undefined) return new GraphQLRequestError(error.message, code, { cause: error });
        return new GraphQLRequestError(this.maskErrors ? MASKED_MESSAGE : error.message, 'INTERNAL_SERVER_ERROR', { cause: error });
    }

    /**
     * Creates the `GraphQLError` of a request error, with its code and extensions.
     * @param error The request error.
     * @returns The error added to the response by `graphql-js`.
     */
    public toGraphQLError(error: GraphQLRequestError): GraphQLError {
        return new GraphQLError(error.message, { extensions: error.extensions });
    }

    private codeOf(error: Error): string | undefined {
        if (error instanceof PipeStepError) return 'BAD_USER_INPUT';
        if (error.name === 'AuthenticationError') return 'UNAUTHENTICATED';
        if (error.name === 'AuthorizationError') return 'FORBIDDEN';
        if (error instanceof ExecutionTimeoutError) return 'TIMEOUT';

        const status = (error as { status?: unknown }).status;
        return typeof status === 'number' ? HTTP_CODES.get(status) : undefined;
    }
}

/**
 * A singleton instance of GraphQLErrorMapperStatic.
 */
export const GraphQLErrorMapper = new GraphQLErrorMapperStatic();
