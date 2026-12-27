import { GraphQLField } from './graphql-field';

/**
 * A method decorator that resolves a field of the query root type, such as `Query.user`.
 * @param name The name of the field. Defaults to the method name.
 * @returns A method decorator.
 */
export function Query(name?: string): MethodDecorator {
    return GraphQLField('query', name);
}
