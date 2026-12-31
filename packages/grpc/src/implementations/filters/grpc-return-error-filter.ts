import { Inject } from '@axisparkjs/di';
import { Catch, Context, ExecutionTransport, Filter, FilteredError, StepPriority } from '@axisparkjs/engine';
import { Logger } from '@axisparkjs/logger';
import { status } from '@grpc/grpc-js';
import { GRPC_LOGGER } from '../../di/tokens';
import { GrpcContext } from '../../types';
import { GrpcErrorMapper } from '../errors';
import { GrpcResults } from '../results';

/**
 * A global filter for returning the errors of the gRPC handlers to the clients as gRPC statuses, mapped by the `GrpcErrorMapper`. The
 * errors mapped to `INTERNAL` are logged, because their details are hidden from the clients.
 */
@Filter({ global: true, transport: ExecutionTransport.Grpc, priority: StepPriority.Base })
export class GrpcReturnErrorFilter {
    constructor(@Inject(GRPC_LOGGER) private readonly logger: Logger) {}

    /**
     * Handles errors by returning them as gRPC error results.
     * @param error The error to handle.
     * @param context The gRPC context of the call.
     * @returns An ErrorGrpcResult.
     */
    @Catch(Error)
    public async error(@FilteredError() error: Error, @Context() context: GrpcContext) {
        const grpcError = GrpcErrorMapper.map(error);
        if (grpcError.code === status.INTERNAL && grpcError !== error) {
            await this.logger.error(`Unexpected error handling the gRPC call ${context.definition.path}`, error);
        }
        return GrpcResults.Error(grpcError);
    }
}
