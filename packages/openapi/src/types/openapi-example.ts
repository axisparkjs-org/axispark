/**
 * A named example of a request body, a response or a parameter: an OpenAPI Example Object.
 *
 * @example
 * ```ts
 * const examples: Record<string, OpenApiExample> = { done: { summary: 'A finished todo', value: { task: 'Write the docs', done: true } } };
 * ```
 */
export interface OpenApiExample {
    /** A short description of the example. */
    summary?: string;
    /** A long description of the example. */
    description?: string;
    /** The value of the example. */
    value?: unknown;
    /** A URL that points to the value of the example, instead of `value`. */
    externalValue?: string;
}
