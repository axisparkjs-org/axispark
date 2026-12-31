import type { GraphQLError } from 'graphql';

/**
 * The outcome of the execution of a field: the value returned to `graphql-js`, or the error added to the `errors` of the response.
 */
export type GraphQLResponse = { value: unknown; error?: undefined } | { value?: undefined; error: GraphQLError };
