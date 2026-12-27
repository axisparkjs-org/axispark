import { ResultDefinition } from '@axisparkjs/engine';
import { GraphQLContext } from '../../types';
import { GraphQLDefinitionError } from '../../definitions/graphql-definition-error';
import { GraphQLErrorMapper, GraphQLRequestError } from '../errors';
import { GraphQLSubscriptionStream } from './graphql-subscription-stream';

/**
 * An abstract class for representing GraphQL results. Processing a result stores the response of the field in the context.
 */
export abstract class GraphQLResult<T = unknown> extends ResultDefinition<T> {
    public constructor(value: T, rc: number) {
        super(value, rc);
    }

    abstract process(context: GraphQLContext): Promise<void>;
}

/**
 * A successful result: the value of the field, where `undefined` is `null`. The handler of a subscription returns an `AsyncIterable` with
 * its events: the result is processed until the subscription ends, so the `@Signal()` of the handler stays linked to the operation.
 */
export class OkGraphQLResult<T = unknown> extends GraphQLResult<T> {
    public constructor(value: T) {
        super(value, 0);
    }

    public async process(context: GraphQLContext): Promise<void> {
        if (context.definition.kind !== 'subscription') {
            context.response = { value: this.value === undefined ? null : this.value };
            context.onResponse?.();
            return;
        }

        if (!this.isAsyncIterable(this.value)) {
            const { parentType, fieldName } = context.definition;
            const error = new GraphQLDefinitionError(`The subscription ${parentType}.${fieldName} must return an AsyncIterable`);
            context.response = { error: GraphQLErrorMapper.toGraphQLError(GraphQLErrorMapper.map(error)) };
            context.onResponse?.();
            return;
        }

        const stream = new GraphQLSubscriptionStream(this.value, context.cancel);
        context.response = { value: stream };
        context.onResponse?.();
        await stream.finished;
    }

    private isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
        return typeof value === 'object' && value !== null && typeof (value as AsyncIterable<unknown>)[Symbol.asyncIterator] === 'function';
    }
}

/**
 * A result for errors: the field resolves to an entry of the `errors` of the response, with its `path` and `extensions.code`.
 */
export class ErrorGraphQLResult extends GraphQLResult<GraphQLRequestError> {
    public constructor(error: GraphQLRequestError) {
        super(error, 1);
    }

    public async process(context: GraphQLContext): Promise<void> {
        context.response = { error: GraphQLErrorMapper.toGraphQLError(this.value) };
        context.onResponse?.();
    }
}
