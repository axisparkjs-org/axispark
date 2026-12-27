import { ServerWritableStream, status } from '@grpc/grpc-js';
import { GrpcContext } from '../../types';
import { GrpcErrorMapper } from '../errors';
import { GrpcMetadataBuilder } from './grpc-metadata-builder';
import { GrpcErrorSender } from './grpc-error-sender';
import type { GrpcResultOptions } from './grpc-result';

/**
 * Writes the response of a server or bidirectional streaming call.
 *
 * The items of an `AsyncIterable` are written one by one, waiting for the `drain` event when the call buffers too much, and the call is
 * ended with the trailers when the iterable ends. When the client cancels the call, the writer stops and calls `return()` on the iterator.
 * When the iterable throws, the error is sent as a gRPC status, mapped like the errors of the handlers, and `return()` is called.
 */
export class GrpcStreamWriter {
    private readonly call: ServerWritableStream<unknown, unknown>;

    /**
     * @param context The context of the call.
     * @param options The metadata and the trailers of the response.
     */
    constructor(
        private readonly context: GrpcContext,
        private readonly options: GrpcResultOptions
    ) {
        this.call = context.call as ServerWritableStream<unknown, unknown>;
    }

    /**
     * Writes the value to the call and ends it.
     * @param value An `AsyncIterable` with the messages, or a single message.
     */
    public async write(value: unknown): Promise<void> {
        const metadata = GrpcMetadataBuilder.build(this.options.metadata);
        if (metadata) this.call.sendMetadata(metadata);

        if (!this.isAsyncIterable(value)) {
            if (value !== undefined && value !== null) this.call.write(value);
            this.end();
            return;
        }
        await this.writeIterable(value);
    }

    private async writeIterable(iterable: AsyncIterable<unknown>): Promise<void> {
        const iterator = iterable[Symbol.asyncIterator]();
        let cancelled = false;
        let onCancel!: () => void;
        const cancellation = new Promise<typeof CANCELLED>((resolve) => {
            onCancel = () => {
                cancelled = true;
                resolve(CANCELLED);
            };
            this.call.once('cancelled', onCancel);
        });

        try {
            while (!cancelled) {
                const next = await Promise.race([iterator.next(), cancellation]);
                if (next === CANCELLED || next.done) break;
                if (!this.call.write(next.value)) await Promise.race([new Promise((resolve) => this.call.once('drain', resolve)), cancellation]);
            }
            if (cancelled) {
                this.context.response = { code: status.CANCELLED, message: 'The client cancelled the gRPC call' };
                // Not awaited: a generator that is still waiting for its next item only returns when that item arrives.
                void this.close(iterator);
                return;
            }
            this.end();
        } catch (error) {
            GrpcErrorSender.send(this.context, GrpcErrorMapper.map(error));
            await this.close(iterator);
        } finally {
            this.call.removeListener('cancelled', onCancel);
        }
    }

    private end(): void {
        this.call.end(GrpcMetadataBuilder.build(this.options.trailers));
        this.context.response = { code: status.OK };
    }

    private async close(iterator: AsyncIterator<unknown>): Promise<void> {
        try {
            await iterator.return?.();
        } catch {
            // The iterator failed while closing: the call is already answered.
        }
    }

    private isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
        return typeof value === 'object' && value !== null && typeof (value as AsyncIterable<unknown>)[Symbol.asyncIterator] === 'function';
    }
}

const CANCELLED = Symbol('cancelled');
