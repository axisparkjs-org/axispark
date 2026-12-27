import { Inject, Injectable } from '@axisparkjs/di';
import { TimeoutDefinition, TimeoutResolver } from '@axisparkjs/engine';
import { GRPC_OPTIONS } from '../../di/tokens';
import { GrpcPluginOptions, GrpcTimeoutOptions } from '../../plugin/grpc-plugin-options';
import { GrpcDeadlineExceededError } from '../errors';

/**
 * A resolver for handling the timeouts of the gRPC calls. It throws a `GrpcDeadlineExceededError` with the configured message, which is
 * sent to the client as a `DEADLINE_EXCEEDED` status. For streaming responses, the timeout covers the execution until the handler returns
 * the iterable, not the consumption of the stream.
 */
@Injectable()
export class GrpcTimeoutResolver implements TimeoutResolver {
    private readonly options: GrpcTimeoutOptions | undefined;

    constructor(@Inject(GRPC_OPTIONS) options?: GrpcPluginOptions) {
        this.options = options?.timeoutOptions;
    }

    public async resolve(timeout: TimeoutDefinition): Promise<void> {
        const message = this.options?.message;
        throw new GrpcDeadlineExceededError(typeof message === 'function' ? message(timeout.time) : message || `Request timed out after ${timeout.time}ms`);
    }
}
