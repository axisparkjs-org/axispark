import { ExecutionContext } from '../execution';

/**
 * An abstract class representing the definition of a result in the execution context.
 * It encapsulates the value and return code of the result.
 *
 * `ExecutionEngine.execute()` unlinks `context.signal` from the signal of the transport when the execution ends. A result that keeps
 * working after `process()` returns, such as a stream (an `AsyncIterable` consumed by gRPC server streaming or GraphQL subscriptions),
 * must stop by itself when the client goes away: listen to the signal of the transport and call `return()` on the iterator.
 */
export abstract class ResultDefinition<T = unknown> {
    public constructor(
        public readonly value: T,
        public readonly rc: number
    ) {}

    /**
     * Processes the result using the provided execution context.
     * @param context The execution context containing relevant information for processing.
     * @returns A promise resolving when the result has been processed.
     */
    abstract process(context: ExecutionContext): Promise<void>;
}
