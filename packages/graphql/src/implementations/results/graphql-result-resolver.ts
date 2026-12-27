import { Injectable } from '@axisparkjs/di';
import { ResultDefinition, ResultResolver } from '@axisparkjs/engine';
import { OkGraphQLResult } from './graphql-result';

/**
 * A resolver for creating GraphQL results from the values returned by the handlers.
 */
@Injectable()
export class GraphQLResultResolver implements ResultResolver {
    /**
     * Resolves a value into a successful GraphQL result.
     * @param result The value returned by the handler.
     * @returns The GraphQL result.
     */
    public resolve(result: unknown): ResultDefinition {
        return new OkGraphQLResult(result);
    }
}
