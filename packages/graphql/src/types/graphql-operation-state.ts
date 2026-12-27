import { ScopedContainer } from '@axisparkjs/di';
import { GraphQLOperationRequest } from './graphql-operation-request';

/**
 * The state of a GraphQL operation, shared by every field executed by the operation. It is the context value of `graphql-js`.
 */
export interface GraphQLOperationState {
    /** The request that carries the operation. */
    request: GraphQLOperationRequest;
    /** The scoped container of the operation, shared by its fields, so scoped providers such as DataLoaders batch their calls. */
    scopedContainer: ScopedContainer;
    /** Aborted when the client disconnects, or when a subscription completes. */
    signal: AbortSignal;
    /** Aborts the signal of the operation. Only set for the operations of the WebSocket server. */
    cancel?: (reason?: unknown) => void;
}
