import { GraphQLField } from './graphql-field';

/**
 * A method decorator that resolves a field of the subscription root type. The handler returns an `AsyncIterable`, such as an async generator, with the events of the subscription.
 * @param name The name of the field. Defaults to the method name.
 * @returns A method decorator.
 */
export function Subscription(name?: string): MethodDecorator {
    return GraphQLField('subscription', name);
}
