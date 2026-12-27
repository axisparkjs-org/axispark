import { GraphQLEngine } from './graphql-engine';

describe('GraphQLEngine', () => {
    it('executes the context with the execution engine', async () => {
        const executionEngine = { execute: jest.fn() };
        const context = { transport: 'graphql' };

        await new GraphQLEngine(executionEngine as any).execute(context as any);

        expect(executionEngine.execute).toHaveBeenCalledWith(context);
    });
});
