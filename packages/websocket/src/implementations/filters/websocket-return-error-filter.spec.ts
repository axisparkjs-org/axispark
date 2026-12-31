import { ParameterDefinition, PipeStepValidationError } from '@axisparkjs/engine';
import { WebSocketReturnErrorFilter } from './websocket-return-error-filter';
import { WebSocketError } from '../errors';

describe('WebSocketReturnErrorFilter', () => {
    const logger = { error: jest.fn() };
    const context = { message: { event: 'ping' } } as any;
    const filter = new WebSocketReturnErrorFilter(logger as any, {} as any);
    beforeEach(() => logger.error.mockClear());

    it('returns WebSocket errors unchanged', async () => {
        const error = new WebSocketError('bad', 4, { description: 'detail' });
        expect((await filter.error(error, context)).value).toBe(error);
        expect(logger.error).not.toHaveBeenCalled();
    });

    it('masks and logs the unexpected errors, with the event name', async () => {
        const error = new Error('oops');
        const result: any = await filter.error(error, context);
        expect(result.value).toMatchObject({ message: 'Internal server error', status: 1, options: { description: "Event 'ping'" } });
        expect(logger.error).toHaveBeenCalledWith("Unexpected error handling the WebSocket event 'ping'", error);

        const withoutMessage: any = await filter.error(error, {} as any);
        expect(withoutMessage.value.options.description).toBe("Event 'undefined'");
    });

    it('keeps the message of the unexpected errors when they are not masked', async () => {
        const result = await new WebSocketReturnErrorFilter(logger as any, { maskErrors: false } as any).error(new Error('oops'), context);
        expect(result.value).toMatchObject({ message: 'oops', status: 1 });
        expect(logger.error).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['validation errors', new PipeStepValidationError({ parameter: 'data' } as ParameterDefinition, 'bad')],
        ['security errors', Object.assign(new Error('Not allowed'), { name: 'AuthorizationError' })],
        ['errors with a client status', Object.assign(new Error('Missing'), { status: 404 })]
    ])('keeps the message of the %s', async (_name, error) => {
        expect((await filter.error(error, context)).value).toMatchObject({ message: error.message, status: 1 });
        expect(logger.error).not.toHaveBeenCalled();
    });
});
