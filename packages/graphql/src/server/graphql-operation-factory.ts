import { Injectable, ScopedContainerManager } from '@axisparkjs/di';
import { GraphQLOperationRequest, GraphQLOperationState } from '../types';

/**
 * Creates the state of the GraphQL operations: one scoped container per operation, shared by every field of the operation.
 */
@Injectable()
export class GraphQLOperationFactory {
    constructor(private readonly scopedContainerManager: ScopedContainerManager) {}

    /**
     * Creates the state of an operation.
     * @param request The request that carries the operation.
     * @param signal The signal of the operation.
     * @param cancel Aborts the signal of the operation, for the subscriptions.
     * @returns The state of the operation, used as the context value of `graphql-js`.
     */
    public create(request: GraphQLOperationRequest, signal: AbortSignal, cancel?: (reason?: unknown) => void): GraphQLOperationState {
        return { request, scopedContainer: this.scopedContainerManager.create(), signal, ...(cancel ? { cancel } : {}) };
    }
}
