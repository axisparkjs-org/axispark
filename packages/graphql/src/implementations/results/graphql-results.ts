import { GraphQLRequestError } from '../errors';
import { ErrorGraphQLResult, OkGraphQLResult } from './graphql-result';

/**
 * A static class for creating GraphQL results.
 */
export class GraphQLResultsStatic {
    /**
     * Creates a successful result.
     * @param value The value of the field, or an `AsyncIterable` with the events of a subscription.
     */
    public Ok(value: unknown) {
        return new OkGraphQLResult(value);
    }
    /**
     * Creates an error result.
     * @param error The error added to the `errors` of the response.
     */
    public Error(error: GraphQLRequestError) {
        return new ErrorGraphQLResult(error);
    }
}

/**
 * A singleton instance of GraphQLResultsStatic for creating GraphQL results.
 */
export const GraphQLResults = new GraphQLResultsStatic();
