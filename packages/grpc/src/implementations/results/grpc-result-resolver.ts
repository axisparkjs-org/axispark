import { Injectable } from '@axisparkjs/di';
import { ResultDefinition, ResultResolver } from '@axisparkjs/engine';
import { OkGrpcResult } from './grpc-result';

/**
 * A resolver for creating gRPC results from the values returned by the handlers.
 */
@Injectable()
export class GrpcResultResolver implements ResultResolver {
    /**
     * Resolves a value into a successful gRPC result.
     * @param result The value returned by the handler.
     * @returns The gRPC result.
     */
    public resolve(result: unknown): ResultDefinition {
        return new OkGrpcResult(result);
    }
}
