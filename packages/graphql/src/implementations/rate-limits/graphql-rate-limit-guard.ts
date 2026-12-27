import { Inject } from '@axisparkjs/di';
import { Check, Context, ExecutionTransport, Guard, RateLimitGenerator, RateLimitProcessor, StepPriority } from '@axisparkjs/engine';
import { GRAPHQL_OPTIONS } from '../../di/tokens';
import { GraphQLPluginOptions } from '../../plugin/graphql-plugin-options';
import { GraphQLContext } from '../../types';
import { GraphQLRateLimitedError } from '../errors';

/**
 * Applies the rate limits of the GraphQL root fields (queries, mutations and subscriptions) and raises a `GraphQLRateLimitedError` when a
 * client exceeds them. The `@ResolveField()` methods are never limited, so a list of parents does not consume the limit.
 */
@Guard({ transport: ExecutionTransport.GraphQL, priority: StepPriority.Critical })
export class GraphQLRateLimitGuard {
    constructor(
        private readonly rateLimitGenerator: RateLimitGenerator,
        private readonly rateLimitProcessor: RateLimitProcessor,
        @Inject(GRAPHQL_OPTIONS) private readonly options: GraphQLPluginOptions
    ) {}

    @Check()
    public async failedCheckRateLimit(@Context() context: GraphQLContext): Promise<void> {
        if (context.definition.kind === 'field') return;

        const definition = this.rateLimitGenerator.generate(context);
        const decision = await this.rateLimitProcessor.process(definition, context);
        if (!decision || decision.allowed) return;

        throw new GraphQLRateLimitedError(this.getMessage(decision.retryAfterMs), decision.retryAfterMs);
    }

    private getMessage(retryAfterMs: number): string {
        const message = this.options.rateLimitOptions?.message;
        if (typeof message === 'function') return message(retryAfterMs);
        return message ?? 'Too many requests. Please try again later.';
    }
}
