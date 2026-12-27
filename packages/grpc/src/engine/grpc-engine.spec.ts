import { GrpcEngine } from './grpc-engine';

describe('GrpcEngine', () => {
    it('runs the context through the execution engine', async () => {
        const executionEngine = { execute: jest.fn() };
        const context: any = {};
        await new GrpcEngine(executionEngine as any).execute(context);
        expect(executionEngine.execute).toHaveBeenCalledWith(context);
    });
});
