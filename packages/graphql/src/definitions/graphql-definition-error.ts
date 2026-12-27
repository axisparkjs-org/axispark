/**
 * An error thrown when the GraphQL resolvers declared in the application do not match the schema, for example when a field does not exist
 * in its type, or two methods resolve the same field. It is thrown when the plugin is registered, so the application fails at startup.
 */
export class GraphQLDefinitionError extends Error {
    public constructor(message: string) {
        super(message);
        this.name = this.constructor.name;
    }
}
