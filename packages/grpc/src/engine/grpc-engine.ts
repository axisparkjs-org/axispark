import { Executable } from '@axisparkjs/common';
import { Injectable } from '@axisparkjs/di';
import { ExecutionEngine } from '@axisparkjs/engine';
import { GrpcContext } from '../types';

/**
 * A class for running gRPC calls through the execution engine.
 */
@Injectable()
export class GrpcEngine implements Executable {
    constructor(private readonly executionEngine: ExecutionEngine) {}

    /**
     * Executes the gRPC call of the provided context.
     * @param context The gRPC context for execution.
     */
    public async execute(context: GrpcContext): Promise<void> {
        await this.executionEngine.execute(context);
    }
}
