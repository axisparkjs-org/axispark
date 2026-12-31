/**
 * Enumeration of the GraphQL parameters that can be injected into handlers.
 */
export enum GraphQLParameter {
    Args = 'graphql-args',
    Parent = 'graphql-parent',
    Info = 'graphql-info',
    Context = 'graphql-context',
    Request = 'graphql-request'
}
