import type { GraphQLResolveInfo } from 'graphql';
import { GraphQLOperationState } from '../types';

/**
 * The input of a {@link GraphQLFieldHandler}: the arguments of a resolver of `graphql-js`.
 */
export interface GraphQLFieldInput {
    /** The parent value of the field. */
    parent: unknown;
    /** The arguments of the field. */
    args: Record<string, unknown>;
    /** The state of the operation, which is the context value of `graphql-js`. */
    operation: GraphQLOperationState;
    /** The information of the field. */
    info: GraphQLResolveInfo;
}

/**
 * A function that runs a field through the execution engine and returns its value, or throws its `GraphQLError`.
 */
export type GraphQLFieldHandler = (input: GraphQLFieldInput) => Promise<unknown>;
