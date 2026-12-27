import { ClientDisconnectedError } from '@axisparkjs/engine';

/**
 * The stream of the events of a subscription, returned to `graphql-js`. It tells when the subscription ends: the source ends or fails, or
 * the client completes the subscription or disconnects, in which case `graphql-ws` calls `return()` and the signal of the operation is
 * aborted, so the `@Signal()` of the handler is aborted too.
 */
export class GraphQLSubscriptionStream<T = unknown> implements AsyncIterable<T> {
    /** Resolved when the subscription ends. */
    public readonly finished: Promise<void>;
    private finish!: () => void;

    /**
     * @param source The events returned by the handler.
     * @param cancel Aborts the signal of the operation.
     */
    constructor(
        private readonly source: AsyncIterable<T>,
        private readonly cancel?: (reason?: unknown) => void
    ) {
        this.finished = new Promise((resolve) => (this.finish = resolve));
    }

    [Symbol.asyncIterator](): AsyncIterator<T> {
        const iterator = this.source[Symbol.asyncIterator]();
        return {
            next: async () => {
                try {
                    const result = await iterator.next();
                    if (result.done) this.finish();
                    return result;
                } catch (error) {
                    this.finish();
                    throw error;
                }
            },
            return: async (value?: unknown) => {
                this.cancel?.(new ClientDisconnectedError('The client completed the GraphQL subscription'));
                this.finish();
                return iterator.return ? await iterator.return(value) : { done: true, value: value as T };
            }
        };
    }
}
