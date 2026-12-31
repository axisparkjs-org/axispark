import { randomUUID } from 'node:crypto';
import { CacheStore } from '@axisparkjs/store';

interface KeptGeneration {
    generation: string;
    expiresAt: number;
}

/**
 * Keeps the generation of the cached results of each handler, which is part of the keys of its entries. Changing the generation evicts
 * every entry of the handler.
 *
 * A generation is a random id that is never used twice. A store can remove it like any other value, for example the least recently used one:
 * then a new id is created, so the entries that were evicted before never become valid again.
 *
 * The generations read from each store are kept in memory for a while, so a cache hit does not read them from the store every time.
 */
export class CacheGenerations {
    private readonly kept = new WeakMap<CacheStore, Map<string, KeptGeneration>>();
    private readonly reads = new WeakMap<CacheStore, Map<string, Promise<string>>>();
    private ttl = 1_000;

    /**
     * Sets how long the generations are kept in memory before they are read again from the store.
     * @param ttl The time in milliseconds. `0` reads them every time.
     */
    public setTtl(ttl: number): void {
        this.ttl = Math.max(0, ttl);
    }

    /**
     * Returns the generation of a handler, and creates it when the store does not have it. The concurrent calls share the same read, so
     * they never create several generations.
     * @param store The store of the entries.
     * @param handler The name of the handler.
     * @returns The current generation.
     */
    public async get(store: CacheStore, handler: string): Promise<string> {
        const kept = this.keptOf(store).get(handler);
        if (kept && kept.expiresAt > Date.now()) return kept.generation;

        const reads = this.readsOf(store);
        let read = reads.get(handler);
        if (!read) {
            read = this.read(store, handler, kept).finally(() => reads.delete(handler));
            reads.set(handler, read);
        }
        return await read;
    }

    /**
     * Replaces the generation of a handler with a new one, so its current entries are never read again.
     * @param store The store of the entries.
     * @param handler The name of the handler.
     */
    public async renew(store: CacheStore, handler: string): Promise<string> {
        const generation = randomUUID();
        await store.set(this.keyOf(handler), generation);
        this.keep(store, handler, generation);
        return generation;
    }

    private async read(store: CacheStore, handler: string, previous: KeptGeneration | undefined): Promise<string> {
        const stored = await store.get<string | number>(this.keyOf(handler));
        // The handler was evicted while the store was answering: the value that was read can be the evicted one.
        const current = this.keptOf(store).get(handler);
        if (current && current !== previous) return current.generation;

        if (stored === undefined || stored === null) return await this.renew(store, handler);

        // The previous versions stored a counter.
        const generation = String(stored);
        this.keep(store, handler, generation);
        return generation;
    }

    private keep(store: CacheStore, handler: string, generation: string): void {
        this.keptOf(store).set(handler, { generation, expiresAt: Date.now() + this.ttl });
    }

    private keptOf(store: CacheStore): Map<string, KeptGeneration> {
        let kept = this.kept.get(store);
        if (!kept) {
            kept = new Map();
            this.kept.set(store, kept);
        }
        return kept;
    }

    private readsOf(store: CacheStore): Map<string, Promise<string>> {
        let reads = this.reads.get(store);
        if (!reads) {
            reads = new Map();
            this.reads.set(store, reads);
        }
        return reads;
    }

    private keyOf(handler: string): string {
        return `gen:${handler}`;
    }
}
