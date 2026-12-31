import { CacheDefinition, ParameterDefinition, RateLimitDefinition, TimeoutDefinition } from '@axisparkjs/engine';
import { Metadata, status } from '@grpc/grpc-js';
import { PassThrough } from 'node:stream';
import { FakeCall } from '../../test/fake-call';
import { GrpcCacheResolver } from './caches';
import { GrpcDeadlineExceededError, GrpcError, GrpcNotFoundError, GrpcResourceExhaustedError } from './errors';
import { GrpcReturnErrorFilter } from './filters';
import { GrpcCallResolver, GrpcContextResolver, GrpcMetadataResolver, GrpcRequestResolver, GrpcStreamResolver } from './parameters';
import { GrpcRateLimitGuard, GrpcRateLimitResolver } from './rate-limits';
import { ErrorGrpcResult, GrpcResultResolver, GrpcResults, OkGrpcResult } from './results';
import { GrpcTimeoutResolver } from './timeouts';

const unary = { requestStream: false, responseStream: false, path: '/test.v1.UserService/GetUser' };

describe('GrpcReturnErrorFilter', () => {
    const logger = { error: jest.fn() };
    const filter = new GrpcReturnErrorFilter(logger as any);
    const context: any = { definition: unary };
    beforeEach(() => logger.error.mockClear());

    it('returns the gRPC errors without logging them', async () => {
        const error = new GrpcNotFoundError('missing');
        const result = await filter.error(error, context);
        expect(result).toBeInstanceOf(ErrorGrpcResult);
        expect(result.value).toBe(error);
        expect(logger.error).not.toHaveBeenCalled();
    });

    it('logs the unknown errors that are mapped to INTERNAL', async () => {
        const error = new Error('boom');
        const result = await filter.error(error, context);
        expect(result.value).toMatchObject({ code: status.INTERNAL, message: 'Internal server error' });
        expect(logger.error).toHaveBeenCalledWith('Unexpected error handling the gRPC call /test.v1.UserService/GetUser', error);
    });

    it('does not log a GrpcInternalError thrown by the handler', async () => {
        await filter.error(new GrpcError('handled', status.INTERNAL), context);
        expect(logger.error).not.toHaveBeenCalled();
    });
});

describe('gRPC parameters', () => {
    const call = new FakeCall();
    call.metadata.add('x-tenant', 'acme');
    call.metadata.add('x-list', 'a');
    call.metadata.add('x-list', 'b');
    const context: any = { call, metadata: call.metadata, request: { id: '1' } };
    const parameter = (field?: string) => new ParameterDefinition(class {}, 'method', 0, 'grpc-metadata', field);

    it('resolves the request, the call and the context', () => {
        expect(new GrpcRequestResolver().resolve(context)).toEqual({ id: '1' });
        expect(new GrpcCallResolver().resolve(context)).toBe(call);
        expect(new GrpcContextResolver().resolve(context)).toBe(context);
    });

    it('resolves the metadata, by key or every key', () => {
        const resolver = new GrpcMetadataResolver();
        expect(resolver.resolve(context, parameter('X-Tenant'))).toBe('acme');
        expect(resolver.resolve(context, parameter('missing'))).toBeUndefined();
        expect(resolver.resolve(context, parameter())).toEqual({ 'x-tenant': 'acme', 'x-list': ['a', 'b'] });
    });

    it('resolves the incoming stream without destroying the call when the loop ends early', async () => {
        const stream = new PassThrough({ objectMode: true });
        stream.write({ text: 'one' });
        stream.write({ text: 'two' });
        for await (const message of new GrpcStreamResolver().resolve({ call: stream } as any)) {
            expect(message).toEqual({ text: 'one' });
            break;
        }
        expect(stream.destroyed).toBe(false);
    });
});

describe('gRPC results', () => {
    const contextOf = (definition: object, callback?: jest.Mock): any => {
        const call = new FakeCall();
        return { call, callback, definition };
    };

    it('creates results with GrpcResults and the resolver', () => {
        expect(GrpcResults.Ok(1)).toBeInstanceOf(OkGrpcResult);
        expect(GrpcResults.Error(new GrpcNotFoundError('x'))).toBeInstanceOf(ErrorGrpcResult);
        expect(new GrpcResultResolver().resolve('value')).toEqual(new OkGrpcResult('value'));
    });

    it('answers a unary call with the value, the metadata and the trailers', async () => {
        const callback = jest.fn();
        const context = contextOf(unary, callback);
        await GrpcResults.Ok({ id: '1' }, { metadata: { 'x-a': 'a' }, trailers: { 'x-b': ['b', 'c'] } }).process(context);

        expect(context.call.sendMetadata.mock.calls[0][0].get('x-a')).toEqual(['a']);
        expect(callback).toHaveBeenCalledWith(null, { id: '1' }, expect.any(Metadata));
        expect(callback.mock.calls[0][2].get('x-b')).toEqual(['b', 'c']);
        expect(context.response).toEqual({ code: status.OK });
    });

    it('answers a unary call with an empty message for undefined and accepts a Metadata', async () => {
        const callback = jest.fn();
        const context = contextOf(unary, callback);
        const trailers = new Metadata();
        await GrpcResults.Ok(undefined, { trailers }).process(context);

        expect(context.call.sendMetadata).not.toHaveBeenCalled();
        expect(callback).toHaveBeenCalledWith(null, {}, trailers);
    });

    it('does not answer a cancelled call', async () => {
        const callback = jest.fn();
        const context = contextOf(unary, callback);
        context.call.cancelled = true;
        await new OkGrpcResult(1).process(context);
        await new ErrorGrpcResult(new GrpcNotFoundError('x')).process(context);

        expect(callback).not.toHaveBeenCalled();
        expect(context.response).toEqual({ code: status.NOT_FOUND, message: 'x' });
    });

    it('answers errors through the callback, or by emitting them on the stream', async () => {
        const callback = jest.fn();
        await GrpcResults.Error(new GrpcResourceExhaustedError('slow down', { metadata: { 'retry-after-ms': '10' } })).process(contextOf(unary, callback));
        expect(callback).toHaveBeenCalledWith({ code: status.RESOURCE_EXHAUSTED, details: 'slow down', metadata: expect.any(Metadata) });

        const streaming = contextOf({ ...unary, responseStream: true });
        const emitted = jest.fn();
        streaming.call.on('error', emitted);
        await GrpcResults.Error(new GrpcNotFoundError('missing')).process(streaming);
        expect(emitted).toHaveBeenCalledWith({ code: status.NOT_FOUND, details: 'missing', metadata: undefined });
    });

    describe('streaming', () => {
        const streaming = { ...unary, responseStream: true };

        it('writes a single value, or nothing, and ends the call', async () => {
            const context = contextOf(streaming);
            await GrpcResults.Ok({ id: '1' }, { metadata: { a: 'b' }, trailers: { c: 'd' } }).process(context);
            expect(context.call.written).toEqual([{ id: '1' }]);
            expect(context.call.sendMetadata).toHaveBeenCalled();
            expect(context.call.end.mock.calls[0][0].get('c')).toEqual(['d']);

            const empty = contextOf(streaming);
            await new OkGrpcResult(null).process(empty);
            expect(empty.call.written).toEqual([]);
            expect(empty.call.end).toHaveBeenCalledWith(undefined);
            expect(empty.response).toEqual({ code: status.OK });
        });

        it('writes every item of an async iterable and waits for drain', async () => {
            const context = contextOf(streaming);
            context.call.writeResults = [false, true];
            async function* items() {
                yield 1;
                yield 2;
            }
            const processing = new OkGrpcResult(items()).process(context);
            await new Promise((resolve) => setImmediate(resolve));
            expect(context.call.written).toEqual([1]);
            context.call.emit('drain');
            await processing;

            expect(context.call.written).toEqual([1, 2]);
            expect(context.call.end).toHaveBeenCalled();
            expect(context.response).toEqual({ code: status.OK });
        });

        it('stops and returns the iterator when the call is cancelled', async () => {
            const context = contextOf(streaming);
            const returned = jest.fn();
            let resolveNext!: (value: IteratorResult<number>) => void;
            const iterable = {
                [Symbol.asyncIterator]: () => ({
                    next: () => new Promise<IteratorResult<number>>((resolve) => (resolveNext = resolve)),
                    return: async () => {
                        returned();
                        return { done: true, value: undefined };
                    }
                })
            };
            const processing = new OkGrpcResult(iterable).process(context);
            await new Promise((resolve) => setImmediate(resolve));
            context.call.cancel();
            await processing;
            resolveNext({ done: false, value: 1 });

            expect(returned).toHaveBeenCalled();
            expect(context.call.end).not.toHaveBeenCalled();
            expect(context.response).toEqual({ code: status.CANCELLED, message: 'The client cancelled the gRPC call' });
            expect(context.call.listenerCount('cancelled')).toBe(0);
        });

        it('stops waiting for drain when the call is cancelled', async () => {
            const context = contextOf(streaming);
            context.call.writeResults = [false];
            async function* items() {
                yield 1;
                yield 2;
            }
            const processing = new OkGrpcResult(items()).process(context);
            await new Promise((resolve) => setImmediate(resolve));
            context.call.cancel();
            await processing;
            expect(context.call.written).toEqual([1]);
        });

        it('sends the error of the iterable as a status and returns the iterator', async () => {
            const context = contextOf(streaming);
            const emitted = jest.fn();
            context.call.on('error', emitted);
            const iterable = {
                [Symbol.asyncIterator]: () => ({
                    next: async () => {
                        throw new Error('broken');
                    },
                    return: async () => {
                        throw new Error('also broken');
                    }
                })
            };
            await new OkGrpcResult(iterable).process(context);

            expect(emitted).toHaveBeenCalledWith(expect.objectContaining({ code: status.INTERNAL }));
            expect(context.response).toEqual({ code: status.INTERNAL, message: 'Internal server error' });
        });

        it('supports iterators without return', async () => {
            const context = contextOf(streaming);
            context.call.on('error', () => undefined);
            const iterable = { [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new GrpcNotFoundError('gone')) }) };
            await new OkGrpcResult(iterable).process(context);
            expect(context.response).toEqual({ code: status.NOT_FOUND, message: 'gone' });
        });
    });
});

describe('GrpcTimeoutResolver', () => {
    const timeout = { time: 100 } as TimeoutDefinition;

    it('throws a GrpcDeadlineExceededError with the default or the configured message', async () => {
        await expect(new GrpcTimeoutResolver().resolve(timeout)).rejects.toThrow(new GrpcDeadlineExceededError('Request timed out after 100ms'));
        await expect(new GrpcTimeoutResolver({ timeoutOptions: { message: 'Too slow' } } as any).resolve(timeout)).rejects.toThrow('Too slow');
        await expect(new GrpcTimeoutResolver({ timeoutOptions: { message: (time: number) => `${time} ms` } } as any).resolve(timeout)).rejects.toThrow(
            '100 ms'
        );
    });
});

describe('GrpcRateLimitGuard', () => {
    const definition = new RateLimitDefinition(1_000, 1);
    const create = (decision: unknown, rateLimitOptions?: object) => {
        const generator = { generate: jest.fn().mockReturnValue(definition) };
        const processor = { process: jest.fn().mockResolvedValue(decision) };
        return new GrpcRateLimitGuard(generator as any, processor as any, { rateLimitOptions } as any);
    };
    const context: any = {};

    it('allows the calls within the limit or without a decision', async () => {
        await expect(create({ allowed: true, retryAfterMs: 0 }).failedCheckRateLimit(context)).resolves.toBeUndefined();
        await expect(create(undefined).failedCheckRateLimit(context)).resolves.toBeUndefined();
    });

    it('throws RESOURCE_EXHAUSTED with the retry-after-ms trailer', async () => {
        const promise = create({ allowed: false, retryAfterMs: 750 }).failedCheckRateLimit(context);
        await expect(promise).rejects.toBeInstanceOf(GrpcResourceExhaustedError);
        await expect(promise).rejects.toMatchObject({ message: 'Too many requests. Please try again later.', metadata: { 'retry-after-ms': '750' } });
    });

    it('uses the configured message', async () => {
        await expect(create({ allowed: false, retryAfterMs: 1 }, { message: 'Slow down' }).failedCheckRateLimit(context)).rejects.toThrow('Slow down');
        await expect(create({ allowed: false, retryAfterMs: 5 }, { message: (ms: number) => `Retry in ${ms}` }).failedCheckRateLimit(context)).rejects.toThrow(
            'Retry in 5'
        );
    });
});

describe('GrpcRateLimitResolver', () => {
    const metadata = new Metadata();
    metadata.add('x-api-key', 'key-1');
    metadata.add('x-token-bin', Buffer.from('token'));
    const context = (remoteAddress?: string): any => ({ peer: 'ipv6:[::1]:5000', remoteAddress, metadata });
    const resolver = (by?: unknown) => new GrpcRateLimitResolver({ rateLimitOptions: by === undefined ? undefined : { by } } as any);

    it('identifies the clients by address, falling back to the peer', async () => {
        await expect(resolver().resolve(context('::1'))).resolves.toBe('::1');
        await expect(resolver('address').resolve(context())).resolves.toBe('ipv6:[::1]:5000');
    });

    it('identifies the clients by peer, metadata or function', async () => {
        await expect(resolver('peer').resolve(context('::1'))).resolves.toBe('ipv6:[::1]:5000');
        await expect(resolver('metadata:X-Api-Key').resolve(context())).resolves.toBe('key-1');
        await expect(resolver('metadata:x-token-bin').resolve(context())).resolves.toBe(Buffer.from('token').toString('base64'));
        await expect(resolver('metadata:missing').resolve(context())).resolves.toBeUndefined();
        await expect(resolver('metadata:x').resolve({ peer: 'p' } as any)).resolves.toBeUndefined();
        await expect(resolver(async () => 'user-1').resolve(context())).resolves.toBe('user-1');
    });
});

describe('GrpcCacheResolver', () => {
    const resolver = new GrpcCacheResolver();
    const metadata = new Metadata();
    const definition = new CacheDefinition(1_000);

    it('builds the key of the unary calls with sorted keys and base64 binary fields', () => {
        const key = resolver.resolve({ definition: unary, metadata, request: { b: [{ y: 1, x: 2 }], a: Buffer.from('hi'), c: null } } as any, definition);
        expect(key).toBe(JSON.stringify({ a: Buffer.from('hi').toString('base64'), b: [{ x: 2, y: 1 }], c: null }));
        expect(resolver.resolve({ definition: unary, metadata } as any, definition)).toBe('null');
    });

    it.each(['authorization', 'cookie'])('does not cache the calls with %s metadata without a custom key', (name) => {
        const credentials = new Metadata();
        credentials.set(name, 'a');
        const context = { definition: unary, metadata: credentials, request: {} } as any;

        expect(resolver.resolve(context, definition)).toBeUndefined();
        expect(resolver.resolve(context, new CacheDefinition(1, () => 'user-a'))).toBe('user-a');
    });

    it('uses the custom key', () => {
        expect(resolver.resolve({ definition: unary, request: {} } as any, new CacheDefinition(1, () => 'custom'))).toBe('custom');
    });

    it('never caches the streaming methods', () => {
        expect(resolver.resolve({ definition: { requestStream: true, responseStream: false } } as any, definition)).toBeUndefined();
        expect(resolver.resolve({ definition: { requestStream: false, responseStream: true } } as any, new CacheDefinition(1, () => 'k'))).toBeUndefined();
    });
});
