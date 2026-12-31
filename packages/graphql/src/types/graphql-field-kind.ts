/**
 * The kind of a field resolved by a handler: a root field of a query, a mutation or a subscription, or a field of an object type.
 */
export type GraphQLFieldKind = 'query' | 'mutation' | 'subscription' | 'field';
