import { Check, Context, ExecutionTransport, Guard } from '@axisparkjs/engine';
import { GraphQLContext, GraphQLUnauthenticatedError } from '@axisparkjs/graphql';

/**
 * Requires the `Authorization: Bearer secret` header, or the `token` connection parameter of the subscriptions.
 */
@Guard({ transport: ExecutionTransport.GraphQL, global: false })
export class GraphQLAuthGuard {
    @Check()
    public async check(@Context() context: GraphQLContext): Promise<void> {
        const header = context.request.headers.authorization;
        const token = context.request.connectionParams?.token;
        if (header !== 'Bearer secret' && token !== 'secret') throw new GraphQLUnauthenticatedError('Missing or invalid token');
    }
}
