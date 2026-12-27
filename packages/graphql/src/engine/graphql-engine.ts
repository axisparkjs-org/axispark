import { Executable } from '@axisparkjs/common';
import { Injectable } from '@axisparkjs/di';
import { ExecutionEngine } from '@axisparkjs/engine';
import { GraphQLContext } from '../types';

/**
 * A class for running the GraphQL fields through the execution engine.
 */
@Injectable()
export class GraphQLEngine implements Executable {
    constructor(private readonly executionEngine: ExecutionEngine) {}

    /**
     * Executes the field of the provided context.
     * @param context The GraphQL context for execution.
     */
    public async execute(context: GraphQLContext): Promise<void> {
        await this.executionEngine.execute(context);
    }
}
