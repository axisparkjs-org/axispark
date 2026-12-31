import { InjectionToken } from '@axisparkjs/di';

/**
 * An injection token for the GraphQL plugin options.
 */
export const GRAPHQL_OPTIONS = new InjectionToken('GRAPHQL_OPTIONS');
/**
 * An injection token for the GraphQL logger.
 */
export const GRAPHQL_LOGGER = new InjectionToken('GRAPHQL_LOGGER');
/**
 * An injection token for the executable `GraphQLSchema`, with the resolvers of the handlers.
 */
export const GRAPHQL_SCHEMA = new InjectionToken('GRAPHQL_SCHEMA');
/**
 * An injection token for the GraphQL field definitions generated from the scanned classes.
 */
export const GRAPHQL_DEFINITIONS = new InjectionToken('GRAPHQL_DEFINITIONS');
