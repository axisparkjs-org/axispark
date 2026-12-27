import { ExecutionContext, Parameter } from '@axisparkjs/engine';
import type { DocumentNode, GraphQLResolveInfo } from 'graphql';
import type { GraphQLFieldDefinition } from '../definitions/graphql-field-definition';
import { GraphQLOperationRequest } from './graphql-operation-request';
import { GraphQLParameter } from './graphql-parameter';
import { GraphQLResponse } from './graphql-response';

/**
 * The operation that executes a field.
 */
export interface GraphQLOperation {
    /** The type of the operation. */
    type: 'query' | 'mutation' | 'subscription';
    /** The name of the operation, if it has one. */
    name: string | undefined;
    /** The document of the operation, with its fragments. */
    document: DocumentNode;
    /** The variables of the operation. */
    variables: Record<string, unknown>;
}

/**
 * Represents the context of the execution of a GraphQL field. Extends the ExecutionContext from the engine module.
 *
 * The fields of one operation share its `scopedContainer` and its `signal`, which is aborted when the HTTP client disconnects, or when a
 * subscription completes or its socket is closed.
 */
export interface GraphQLContext extends ExecutionContext {
    /** The operation that executes the field. */
    operation: GraphQLOperation;
    /** The request that carries the operation. */
    request: GraphQLOperationRequest;
    /** The definition of the field resolved by the handler. */
    definition: GraphQLFieldDefinition;
    /** The parent value of the field: `undefined` for the root fields. */
    parent: unknown;
    /** The arguments of the field. */
    args: Record<string, unknown>;
    /** The information of the field given by `graphql-js`. */
    info: GraphQLResolveInfo;
    /** The outcome of the field, set when its result is processed. */
    response?: GraphQLResponse;
    /** Called by the results when the response is set. The subscriptions use it to return the stream before it ends. */
    onResponse?: () => void;
    /** Aborts the signal of the operation. Only set for the operations of the WebSocket server, to end the subscriptions. */
    cancel?: (reason?: unknown) => void;
}

/**
 * A parameter decorator for injecting the {@link GraphQLContext} of the current field.
 * @returns A parameter decorator.
 */
export const GraphQLContext = () => Parameter(GraphQLParameter.Context);
