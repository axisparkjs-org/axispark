import { CacheStore, InMemoryCacheStore } from '@axisparkjs/store';
import { CacheGenerations } from './cache-generations';

describe('CacheGenerations', () => {
    let generations: CacheGenerations;
    let store: InMemoryCacheStore;

    beforeEach(() => {
        generations = new CacheGenerations();
        generations.setTtl(0);
        store = new InMemoryCacheStore();
    });

    it('creates the generation once and reads it from the store', async () => {
        const generation = await generations.get(store, 'A.find');

        expect(await generations.get(store, 'A.find')).toBe(generation);
        expect(await new CacheGenerations().get(store, 'A.find')).toBe(generation);
        expect(await generations.get(store, 'A.list')).not.toBe(generation);
    });

    it('creates a single generation for the concurrent calls', async () => {
        const [first, second] = await Promise.all([generations.get(store, 'A.find'), generations.get(store, 'A.find')]);

        expect(first).toBe(second);
    });

    it('never uses a generation again after the store removes it', async () => {
        const first = await generations.get(store, 'A.find');
        await generations.renew(store, 'A.find');
        await store.delete('gen:A.find');

        expect(await generations.get(store, 'A.find')).not.toBe(first);
    });

    it('keeps the counters stored by the previous versions', async () => {
        await store.set('gen:A.find', 3);

        expect(await generations.get(store, 'A.find')).toBe('3');
    });

    it('returns the new generation when the handler is evicted while the store answers', async () => {
        let answer!: (value: unknown) => void;
        const slow = {
            get: jest.fn(() => new Promise((resolve) => (answer = resolve))),
            set: jest.fn(),
            delete: jest.fn()
        } as unknown as CacheStore;

        const read = generations.get(slow, 'A.find');
        const renewed = await generations.renew(slow, 'A.find');
        answer('evicted');

        expect(await read).toBe(renewed);
    });

    it('reads the generation again after a failure of the store', async () => {
        jest.spyOn(store, 'get').mockRejectedValueOnce(new Error('down'));

        await expect(generations.get(store, 'A.find')).rejects.toThrow('down');
        await expect(generations.get(store, 'A.find')).resolves.toEqual(expect.any(String));
    });
});
