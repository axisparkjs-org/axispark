import { HttpSession } from '@axisparkjs/http';
import { FastifySessionObject } from '@fastify/session';

/** The data of the sessions without values. It is frozen because every session shares it. */
const EMPTY_DATA = Object.freeze({});

/**
 * The session of a Fastify request. The library replaces the session object of the request in `regenerate()` and `reload()`, so the wrapper
 * always reads the current one.
 */
export class FastifyHttpSession<T extends object = Record<string, unknown>> implements HttpSession<T> {
    private current!: FastifySessionObject;

    /**
     * Creates the wrapper.
     * @param request The request that has the session.
     */
    constructor(private readonly request: { session?: FastifySessionObject | null }) {}

    /*
     * `destroy()` removes the session of the request: the last one is used, so the wrapper can still be read. The memory store returns the
     * stored object, so the data, if any, is copied once: the changes are not in the store until the session is saved, and `reload()` discards them.
     */
    private get session(): FastifySessionObject {
        const session = this.request.session ?? this.current;
        if (session !== this.current) {
            if ((session as any).data) (session as any).data = { ...(session as any).data };
            this.current = session;
        }
        return session;
    }

    get id(): string {
        return this.session.sessionId;
    }

    /** The data of the session. It is empty until the first `set()`, so the requests that only read the session do not modify it. */
    get data(): Readonly<T> {
        return (this.session as any).data ?? EMPTY_DATA;
    }

    get<K extends keyof T>(key: K): T[K] | undefined {
        return this.data[key];
    }

    set<K extends keyof T>(key: K, value: T[K]): void {
        ((this.session as any).data ??= {})[key] = value;
    }

    has<K extends keyof T>(key: K): boolean {
        return key in this.data;
    }

    delete<K extends keyof T>(key: K): boolean {
        return delete (this.data as any)[key];
    }

    clear(): void {
        for (const key of Object.keys(this.data)) delete (this.data as any)[key];
    }

    save(): Promise<void> {
        return this.session.save();
    }

    reload(): Promise<void> {
        return this.session.reload();
    }

    regenerate(): Promise<void> {
        return this.session.regenerate();
    }

    destroy(): Promise<void> {
        return this.session.destroy();
    }

    async touch(): Promise<void> {
        this.session.touch();
    }
}
