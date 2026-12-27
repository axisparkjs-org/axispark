import { Inject, Injectable } from '@axisparkjs/di';
import { ExecutionContext, RateLimitResolver } from '@axisparkjs/engine';
import { GRPC_OPTIONS } from '../../di/tokens';
import { GrpcPluginOptions } from '../../plugin/grpc-plugin-options';
import { GrpcContext } from '../../types';

const METADATA_PREFIX = 'metadata:';

/**
 * Identifies the gRPC clients with the `rateLimitOptions.by` option of the plugin. `RateLimitProcessor` counts the calls per client and
 * method:
 *
 * - `'address'` (default): the IP address of the peer, falling back to the peer when it has no IP address.
 * - `'peer'`: the peer, with its port, which changes with every connection.
 * - `'metadata:<key>'`: the first value of a metadata key, such as an API key.
 * - A function, for example to count the calls per authenticated user.
 */
@Injectable()
export class GrpcRateLimitResolver implements RateLimitResolver {
    constructor(@Inject(GRPC_OPTIONS) private readonly options: GrpcPluginOptions) {}

    public async resolve(context: ExecutionContext): Promise<string | undefined> {
        const grpcContext = context as GrpcContext;
        const by = this.options.rateLimitOptions?.by ?? 'address';
        if (typeof by === 'function') return await by(grpcContext);
        if (by === 'peer') return grpcContext.peer;
        if (by.startsWith(METADATA_PREFIX)) {
            const value = grpcContext.metadata?.get(by.slice(METADATA_PREFIX.length).toLowerCase())[0];
            return typeof value === 'string' || value === undefined ? value : value.toString('base64');
        }
        return grpcContext.remoteAddress ?? grpcContext.peer;
    }
}
