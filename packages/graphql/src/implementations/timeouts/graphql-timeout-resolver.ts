import { Inject, Injectable } from '@axisparkjs/di';
import { TimeoutDefinition, TimeoutResolver } from '@axisparkjs/engine';
import { GRAPHQL_OPTIONS } from '../../di/tokens';
import { GraphQLPluginOptions, GraphQLTimeoutOptions } from '../../plugin/graphql-plugin-options';
import { GraphQLTimeoutError } from '../errors';

/**
 * A resolver for handling the timeouts of the GraphQL fields. It throws a `GraphQLTimeoutError` (`TIMEOUT`) with the configured message.
 * The timeout applies to each field execution; for subscriptions, it covers the execution until the handler returns the iterable, not the
 * life of the subscription.
 */
@Injectable()
export class GraphQLTimeoutResolver implements TimeoutResolver {
    private readonly options: GraphQLTimeoutOptions | undefined;

    constructor(@Inject(GRAPHQL_OPTIONS) options?: GraphQLPluginOptions) {
        this.options = options?.timeoutOptions;
    }

    public async resolve(timeout: TimeoutDefinition): Promise<void> {
        const message = this.options?.message;
        throw new GraphQLTimeoutError(typeof message === 'function' ? message(timeout.time) : message || `Request timed out after ${timeout.time}ms`);
    }
}
