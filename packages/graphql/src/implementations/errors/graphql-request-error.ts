/**
 * Options of a {@link GraphQLRequestError}.
 */
export interface GraphQLRequestErrorOptions {
    /** Extensions added to the error in the response, next to its `code`. */
    extensions?: Record<string, unknown>;
    /** The error that caused this one. It is not sent to the client. */
    cause?: unknown;
}

/**
 * A base class for the errors of the GraphQL fields. A handler that throws it adds an entry to the `errors` of the response with its
 * message, the `path` of the field and `extensions.code`, and the rest of the `data` is returned.
 */
export class GraphQLRequestError extends Error {
    /**
     * @param message The message of the error.
     * @param code The code of the error, sent in `extensions.code`, such as `NOT_FOUND`.
     * @param options The extensions and the cause of the error.
     */
    public constructor(
        message: string,
        public readonly code: string,
        public readonly options?: GraphQLRequestErrorOptions
    ) {
        super(message, options?.cause === undefined ? undefined : { cause: options.cause });
        this.name = this.constructor.name;
    }

    /**
     * The extensions of the error, with its code.
     */
    public get extensions(): Record<string, unknown> {
        return { ...this.options?.extensions, code: this.code };
    }
}
