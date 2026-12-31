import { ClientDisconnectedError, ExecutionTimeoutError, PipeStepError } from '@axisparkjs/engine';
import { GraphQLError } from 'graphql';
import { GraphQLFieldDefinition } from '../definitions';
import { GraphQLContext, GraphQLFieldKind } from '../types';
import { GraphQLCacheResolver } from './caches';
import {
    GraphQLBadUserInputError,
    GraphQLErrorMapper,
    GraphQLForbiddenError,
    GraphQLInternalError,
    GraphQLNotFoundError,
    GraphQLRateLimitedError,
    GraphQLRequestError,
    GraphQLTimeoutError,
    GraphQLUnauthenticatedError
} from './errors';
import { GraphQLReturnErrorFilter } from './filters';
import { GraphQLArgsResolver, GraphQLContextResolver, GraphQLInfoResolver, GraphQLParentResolver, GraphQLRequestResolver } from './parameters';
import { GraphQLRateLimitGuard, GraphQLRateLimitResolver } from './rate-limits';
import { ErrorGraphQLResult, GraphQLResultResolver, GraphQLResults, GraphQLSubscriptionStream, OkGraphQLResult } from './results';
import { GraphQLTimeoutResolver } from './timeouts';

const contextOf = (kind: GraphQLFieldKind = 'query', values: Partial<GraphQLContext> = {}) =>
    ({
        definition: new GraphQLFieldDefinition(class {}, 'field', kind === 'field' ? 'User' : 'Query', 'field', kind, jest.fn()),
        args: { b: 1, a: { d: [{ f: 1, e: 2 }], c: null } },
        parent: { id: '1' },
        info: { fieldName: 'field' },
        request: { headers: {}, remoteAddress: '10.0.0.1' },
        ...values
    }) as unknown as GraphQLContext;

describe('GraphQL errors', () => {
    it('creates the errors with their codes and extensions', () => {
        const cause = new Error('cause');
        const error = new GraphQLRequestError('Custom', 'CUSTOM', { extensions: { field: 'name', code: 'IGNORED' }, cause });

        expect(error).toMatchObject({ name: 'GraphQLRequestError', message: 'Custom', code: 'CUSTOM', cause });
        expect(error.extensions).toEqual({ field: 'name', code: 'CUSTOM' });
        expect(new GraphQLRequestError('Plain', 'PLAIN').extensions).toEqual({ code: 'PLAIN' });
        expect('cause' in new GraphQLRequestError('Plain', 'PLAIN')).toBe(false);

        expect(
            [
                new GraphQLBadUserInputError('m'),
                new GraphQLUnauthenticatedError('m'),
                new GraphQLForbiddenError('m'),
                new GraphQLNotFoundError('m'),
                new GraphQLTimeoutError('m'),
                new GraphQLInternalError('m')
            ].map((value) => [value.name, value.code])
        ).toEqual([
            ['GraphQLBadUserInputError', 'BAD_USER_INPUT'],
            ['GraphQLUnauthenticatedError', 'UNAUTHENTICATED'],
            ['GraphQLForbiddenError', 'FORBIDDEN'],
            ['GraphQLNotFoundError', 'NOT_FOUND'],
            ['GraphQLTimeoutError', 'TIMEOUT'],
            ['GraphQLInternalError', 'INTERNAL_SERVER_ERROR']
        ]);

        const limited = new GraphQLRateLimitedError('Slow down', 1500, { extensions: { scope: 'user' } });
        expect(limited.retryAfterMs).toBe(1500);
        expect(limited.extensions).toEqual({ scope: 'user', retryAfterMs: 1500, code: 'RATE_LIMITED' });
        expect(new GraphQLRateLimitedError('Slow down', 10).extensions).toEqual({ retryAfterMs: 10, code: 'RATE_LIMITED' });
    });
});

describe('GraphQLErrorMapper', () => {
    afterEach(() => GraphQLErrorMapper.configure({}));

    const named = (name: string) => Object.assign(new Error(name), { name });
    const withStatus = (status: unknown) => Object.assign(new Error(`status ${status}`), { status });

    it('maps the errors to their codes', () => {
        const requestError = new GraphQLNotFoundError('Missing');
        expect(GraphQLErrorMapper.map(requestError)).toBe(requestError);

        expect(
            [
                new PipeStepError({} as any, 'Invalid'),
                named('AuthenticationError'),
                named('AuthorizationError'),
                new ExecutionTimeoutError(10),
                withStatus(400),
                withStatus(401),
                withStatus(403),
                withStatus(404),
                withStatus(429)
            ].map((error) => GraphQLErrorMapper.map(error).code)
        ).toEqual(['BAD_USER_INPUT', 'UNAUTHENTICATED', 'FORBIDDEN', 'TIMEOUT', 'BAD_USER_INPUT', 'UNAUTHENTICATED', 'FORBIDDEN', 'NOT_FOUND', 'RATE_LIMITED']);
        expect(GraphQLErrorMapper.map(withStatus(404)).message).toBe('status 404');
    });

    it('masks the unknown errors unless maskErrors is disabled', () => {
        for (const error of [new Error('Secret'), withStatus(500), withStatus('400')]) {
            expect(GraphQLErrorMapper.map(error)).toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error', cause: error });
        }
        expect(GraphQLErrorMapper.map('text')).toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' });

        GraphQLErrorMapper.configure({ maskErrors: false });
        expect(GraphQLErrorMapper.map(new Error('Secret')).message).toBe('Secret');
        expect(GraphQLErrorMapper.map('text').message).toBe('text');
    });

    it('creates the GraphQL errors with their extensions', () => {
        const error = GraphQLErrorMapper.toGraphQLError(new GraphQLNotFoundError('Missing'));

        expect(error).toBeInstanceOf(GraphQLError);
        expect(error.toJSON()).toEqual({ message: 'Missing', extensions: { code: 'NOT_FOUND' } });
    });
});

describe('GraphQL results', () => {
    it('sets the value of the fields, with null for undefined', async () => {
        const context = contextOf('query', { onResponse: jest.fn() });

        await GraphQLResults.Ok({ id: '1' }).process(context);
        expect(context.response).toEqual({ value: { id: '1' } });
        expect(context.onResponse).toHaveBeenCalled();

        const withoutCallback = contextOf();
        await new GraphQLResultResolver().resolve(undefined).process(withoutCallback);
        expect(withoutCallback.response).toEqual({ value: null });
        expect(new GraphQLResultResolver().resolve(1)).toBeInstanceOf(OkGraphQLResult);
    });

    it('sets the errors', async () => {
        const context = contextOf('query', { onResponse: jest.fn() });
        const result = GraphQLResults.Error(new GraphQLForbiddenError('No'));

        expect(result).toBeInstanceOf(ErrorGraphQLResult);
        await result.process(context);
        expect(context.response?.error?.toJSON()).toEqual({ message: 'No', extensions: { code: 'FORBIDDEN' } });
        expect(context.onResponse).toHaveBeenCalled();
        await GraphQLResults.Error(new GraphQLForbiddenError('No')).process(contextOf());
    });

    it('returns the stream of a subscription and waits until it ends', async () => {
        async function* events() {
            yield 1;
            yield 2;
        }
        const context = contextOf('subscription', { onResponse: jest.fn(), cancel: jest.fn() });
        let processed = false;
        const processing = GraphQLResults.Ok(events())
            .process(context)
            .then(() => (processed = true));
        await Promise.resolve();

        expect(context.onResponse).toHaveBeenCalled();
        const stream = context.response?.value as GraphQLSubscriptionStream<number>;
        expect(stream).toBeInstanceOf(GraphQLSubscriptionStream);
        const values: number[] = [];
        for await (const value of stream) values.push(value);
        await processing;

        expect(values).toEqual([1, 2]);
        expect(processed).toBe(true);
        expect(context.cancel).not.toHaveBeenCalled();
    });

    it('sets an error when a subscription does not return an AsyncIterable', async () => {
        for (const value of [undefined, 'text', {}]) {
            const context = contextOf('subscription', { onResponse: jest.fn() });
            await GraphQLResults.Ok(value).process(context);
            expect(context.response?.error?.extensions).toEqual({ code: 'INTERNAL_SERVER_ERROR' });
        }
        const context = contextOf('subscription');
        await GraphQLResults.Ok(1).process(context);
        expect(context.response?.error).toBeDefined();
    });
});

describe('GraphQLSubscriptionStream', () => {
    it('cancels the operation and returns the source when the client completes the subscription', async () => {
        const cancel = jest.fn();
        const source = {
            [Symbol.asyncIterator]: () => ({
                next: jest.fn().mockResolvedValue({ done: false, value: 1 }),
                return: jest.fn().mockResolvedValue({ done: true, value: 'r' })
            })
        };
        const stream = new GraphQLSubscriptionStream(source, cancel);
        const iterator = stream[Symbol.asyncIterator]();

        expect(await iterator.next()).toEqual({ done: false, value: 1 });
        expect(await iterator.return?.()).toEqual({ done: true, value: 'r' });
        await stream.finished;
        expect(cancel.mock.calls[0][0]).toBeInstanceOf(ClientDisconnectedError);
    });

    it('returns without a return method or a cancel function, and ends when the source fails', async () => {
        const stream = new GraphQLSubscriptionStream({ [Symbol.asyncIterator]: () => ({ next: jest.fn().mockRejectedValue(new Error('Failed')) }) });
        const iterator = stream[Symbol.asyncIterator]();

        await expect(iterator.next()).rejects.toThrow('Failed');
        await stream.finished;
        expect(await iterator.return?.('value')).toEqual({ done: true, value: 'value' });
    });
});

describe('GraphQL parameters', () => {
    it('resolves the arguments, the parent, the info, the request and the context', () => {
        const context = contextOf();

        expect(new GraphQLArgsResolver().resolve(context, { field: undefined } as any)).toBe(context.args);
        expect(new GraphQLArgsResolver().resolve(context, { field: 'b' } as any)).toBe(1);
        expect(new GraphQLParentResolver().resolve(context)).toBe(context.parent);
        expect(new GraphQLInfoResolver().resolve(context)).toBe(context.info);
        expect(new GraphQLRequestResolver().resolve(context)).toBe(context.request);
        expect(new GraphQLContextResolver().resolve(context)).toBe(context);
    });
});

describe('GraphQLReturnErrorFilter', () => {
    afterEach(() => GraphQLErrorMapper.configure({}));

    it('returns the mapped errors and logs the unexpected ones', async () => {
        const logger = { error: jest.fn() };
        const filter = new GraphQLReturnErrorFilter(logger as any);
        const context = contextOf();

        const known = await filter.error(new GraphQLNotFoundError('Missing'), context);
        expect(known.value.code).toBe('NOT_FOUND');
        await filter.error(new GraphQLInternalError('Thrown on purpose'), context);
        expect(logger.error).not.toHaveBeenCalled();

        const unknown = new Error('Secret');
        const result = await filter.error(unknown, context);
        expect(result.value).toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' });
        expect(logger.error).toHaveBeenCalledWith('Unexpected error resolving the GraphQL field Query.field', unknown);
    });
});

describe('GraphQLTimeoutResolver', () => {
    it('throws a timeout error with the default or the configured message', async () => {
        const definition = { time: 25 } as any;

        await expect(new GraphQLTimeoutResolver().resolve(definition)).rejects.toThrow(new GraphQLTimeoutError('Request timed out after 25ms'));
        await expect(new GraphQLTimeoutResolver({ timeoutOptions: { message: 'Too slow' } } as any).resolve(definition)).rejects.toThrow('Too slow');
        await expect(new GraphQLTimeoutResolver({ timeoutOptions: { message: (time: number) => `After ${time}` } } as any).resolve(definition)).rejects.toThrow(
            'After 25'
        );
    });
});

describe('GraphQL rate limits', () => {
    const createGuard = (decision: unknown, options: object = {}) => {
        const generator = { generate: jest.fn().mockReturnValue('definition') };
        const processor = { process: jest.fn().mockResolvedValue(decision) };
        return { guard: new GraphQLRateLimitGuard(generator as any, processor as any, options as any), processor };
    };

    it('limits the root fields only', async () => {
        const skipped = createGuard({ allowed: false, retryAfterMs: 5 });
        await expect(skipped.guard.failedCheckRateLimit(contextOf('field'))).resolves.toBeUndefined();
        expect(skipped.processor.process).not.toHaveBeenCalled();

        await expect(createGuard(undefined).guard.failedCheckRateLimit(contextOf())).resolves.toBeUndefined();
        await expect(createGuard({ allowed: true }).guard.failedCheckRateLimit(contextOf('mutation'))).resolves.toBeUndefined();
    });

    it('throws the rate limited errors with the default or the configured message', async () => {
        const decision = { allowed: false, retryAfterMs: 750 };

        await expect(createGuard(decision).guard.failedCheckRateLimit(contextOf())).rejects.toThrow(
            new GraphQLRateLimitedError('Too many requests. Please try again later.', 750)
        );
        await expect(createGuard(decision, { rateLimitOptions: { message: 'Wait' } }).guard.failedCheckRateLimit(contextOf())).rejects.toThrow('Wait');
        await expect(
            createGuard(decision, { rateLimitOptions: { message: (ms: number) => `Wait ${ms}ms` } }).guard.failedCheckRateLimit(contextOf('subscription'))
        ).rejects.toThrow('Wait 750ms');
    });

    it('identifies the clients by address or with a function', async () => {
        const context = contextOf();

        await expect(new GraphQLRateLimitResolver({} as any).resolve(context)).resolves.toBe('10.0.0.1');
        await expect(new GraphQLRateLimitResolver({ rateLimitOptions: { by: 'address' } } as any).resolve({} as any)).resolves.toBeUndefined();
        await expect(new GraphQLRateLimitResolver({ rateLimitOptions: { by: async () => 'user-1' } } as any).resolve(context)).resolves.toBe('user-1');
    });
});

describe('GraphQLCacheResolver', () => {
    const resolver = new GraphQLCacheResolver();

    it('caches the queries by their sorted arguments', () => {
        expect(resolver.resolve(contextOf(), {} as any)).toBe('{"a":{"c":null,"d":[{"e":2,"f":1}]},"b":1}');
        expect(resolver.resolve(contextOf('query', { args: undefined }), {} as any)).toBe('{}');
    });

    it.each([
        ['authorization header', { headers: { authorization: 'Bearer a' } }],
        ['cookie header', { headers: { cookie: 'sid=a' } }],
        ['connection parameters', { headers: {}, connectionParams: { token: 'a' } }]
    ])('does not cache the operations with credentials without a custom key (%s)', (_name, request: any) => {
        expect(resolver.resolve(contextOf('query', { request }), {} as any)).toBeUndefined();
        expect(resolver.resolve(contextOf('query', { request }), { key: () => 'user-a' } as any)).toBe('user-a');
    });

    it('caches the operations of a connection without parameters', () => {
        expect(resolver.resolve(contextOf('query', { args: {}, request: { headers: {}, connectionParams: {} } as any }), {} as any)).toBe('{}');
    });

    it('caches the other fields only with a custom key, and never the subscriptions', () => {
        const key = jest.fn().mockReturnValue('custom');

        expect(resolver.resolve(contextOf('mutation'), {} as any)).toBeUndefined();
        expect(resolver.resolve(contextOf('field'), {} as any)).toBeUndefined();
        expect(resolver.resolve(contextOf('field'), { key } as any)).toBe('custom');
        expect(resolver.resolve(contextOf('subscription'), { key } as any)).toBeUndefined();
    });
});
