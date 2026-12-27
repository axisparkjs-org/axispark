import { Inject, Injectable } from '@axisparkjs/di';
import { ExecutionContext, RateLimitResolver } from '@axisparkjs/engine';
import { GRAPHQL_OPTIONS } from '../../di/tokens';
import { GraphQLPluginOptions } from '../../plugin/graphql-plugin-options';
import { GraphQLContext } from '../../types';

/**
 * Identifies the GraphQL clients with the `rateLimitOptions.by` option of the plugin: by `'address'` (default), the remote address of
 * the request, or with a function, for example to count the executions per authenticated user.
 */
@Injectable()
export class GraphQLRateLimitResolver implements RateLimitResolver {
    constructor(@Inject(GRAPHQL_OPTIONS) private readonly options: GraphQLPluginOptions) {}

    public async resolve(context: ExecutionContext): Promise<string | undefined> {
        const graphqlContext = context as GraphQLContext;
        const by = this.options.rateLimitOptions?.by ?? 'address';
        if (typeof by === 'function') return await by(graphqlContext);
        return graphqlContext.request?.remoteAddress;
    }
}
