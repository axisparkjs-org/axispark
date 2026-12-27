import { Inject } from '@axisparkjs/di';
import { Catch, Context, ExecutionTransport, Filter, FilteredError, StepPriority } from '@axisparkjs/engine';
import { Logger } from '@axisparkjs/logger';
import { GRAPHQL_LOGGER } from '../../di/tokens';
import { GraphQLContext } from '../../types';
import { GraphQLErrorMapper } from '../errors';
import { GraphQLResults } from '../results';

/**
 * A global filter for returning the errors of the GraphQL handlers as entries of the `errors` of the response, mapped by the
 * `GraphQLErrorMapper`. The errors mapped to `INTERNAL_SERVER_ERROR` are logged, because their details are hidden from the clients.
 */
@Filter({ global: true, transport: ExecutionTransport.GraphQL, priority: StepPriority.Base })
export class GraphQLReturnErrorFilter {
    constructor(@Inject(GRAPHQL_LOGGER) private readonly logger: Logger) {}

    /**
     * Handles errors by returning them as GraphQL error results.
     * @param error The error to handle.
     * @param context The GraphQL context of the field.
     * @returns An ErrorGraphQLResult.
     */
    @Catch(Error)
    public async error(@FilteredError() error: Error, @Context() context: GraphQLContext) {
        const requestError = GraphQLErrorMapper.map(error);
        if (requestError.code === 'INTERNAL_SERVER_ERROR' && requestError !== error) {
            await this.logger.error(`Unexpected error resolving the GraphQL field ${context.definition.parentType}.${context.definition.fieldName}`, error);
        }
        return GraphQLResults.Error(requestError);
    }
}
