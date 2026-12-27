import { GraphQLField } from './graphql-field';

/**
 * A method decorator that resolves a field of the mutation root type, such as `Mutation.createUser`.
 * @param name The name of the field. Defaults to the method name.
 * @returns A method decorator.
 */
export function Mutation(name?: string): MethodDecorator {
    return GraphQLField('mutation', name);
}
