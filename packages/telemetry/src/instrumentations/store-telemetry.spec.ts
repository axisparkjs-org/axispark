import { InMemoryCacheStore, InMemoryLockStore, LockStore, MemoryStore, RateLimitStore, StoreContext, StoreProvider } from '@axisparkjs/store';
import { TestTelemetry } from '../../test/test-telemetry';
import { StoreTelemetry } from './store-telemetry';

describe('StoreTelemetry', () => {
    let otel: TestTelemetry;
    const storeContext = {} as StoreContext;

    beforeEach(() => {
        otel = new TestTelemetry().register();
        StoreTelemetry.register(otel.meter());
    });

    afterEach(async () => {
        StoreTelemetry.register(undefined);
        await otel.shutdown();
    });

    const operations = async () =>
        (await otel.dataPoints('axispark.store.operation.duration')).map(({ attributes, value }) => ({ attributes, count: value.count }));

    it('should return a provider with the same kinds whose stores record each operation', async () => {
        const provider = StoreTelemetry.instrument(MemoryStore());
        const cache = await provider('cache', storeContext);

        await cache.set('key', 'value');
        await expect(cache.get('key')).resolves.toBe('value');
        await cache.get('other');

        expect(await operations()).toEqual([
            { attributes: { 'axispark.store.kind': 'cache', 'axispark.store.operation': 'set' }, count: 1 },
            { attributes: { 'axispark.store.kind': 'cache', 'axispark.store.operation': 'get' }, count: 2 }
        ]);
    });

    it('should record the synchronous operations, such as the consume of the in-memory rate limits', async () => {
        const rateLimits = await StoreTelemetry.instrument(MemoryStore())('rate-limit', storeContext);

        expect(rateLimits.consume('key', { ttl: 1_000, limit: 1 })).toEqual({ allowed: true, retryAfterMs: 0 });
        expect(await operations()).toEqual([{ attributes: { 'axispark.store.kind': 'rate-limit', 'axispark.store.operation': 'consume' }, count: 1 }]);
    });

    it('should record the type of the errors of the operations that fail, and rethrow them', async () => {
        class StoreDownError extends Error {}
        const failing: RateLimitStore & LockStore = {
            consume: () => {
                throw new StoreDownError('down');
            },
            acquire: async () => {
                throw new TypeError('down');
            }
        };
        const provider = StoreTelemetry.instrument((() => failing) as unknown as StoreProvider<'rate-limit' | 'lock'>);
        const rateLimits = await provider('rate-limit', storeContext);
        const locks = await provider('lock', storeContext);

        expect(() => rateLimits.consume('key', { ttl: 1, limit: 1 })).toThrow(StoreDownError);
        await expect(locks.acquire('key', 1)).rejects.toThrow(TypeError);

        expect((await operations()).map(({ attributes }) => attributes['error.type'])).toEqual(['StoreDownError', 'TypeError']);
    });

    it('should record the release and the extension of the locks', async () => {
        const locks = await StoreTelemetry.instrument(() => new InMemoryLockStore())('lock', storeContext);

        const lock = await locks.acquire('key', 1_000);
        await lock?.extend(1_000);
        await lock?.release();
        await expect(locks.acquire('missing', 1_000)).resolves.toBeDefined();

        expect((await operations()).map(({ attributes, count }) => [attributes['axispark.store.operation'], count])).toEqual([
            ['acquire', 2],
            ['extend', 1],
            ['release', 1]
        ]);
        expect(lock?.key).toBe('key');
    });

    it('should call the stores directly while the plugin is not registered', async () => {
        StoreTelemetry.register(undefined);
        const store = new InMemoryCacheStore();
        const cache = await StoreTelemetry.instrument(() => store)('cache', storeContext);

        await cache.set('key', 'value');

        await expect(store.get('key')).resolves.toBe('value');
        expect(await operations()).toEqual([]);
    });
});
