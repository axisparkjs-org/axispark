import { HttpSession } from '@axisparkjs/http';
import { Session, SessionData } from 'express-session';

/** The data of the sessions without values. It is frozen because every session shares it. */
const EMPTY_DATA = Object.freeze({});

/**
 * The session of a Express request. The library replaces the session object of the request in `regenerate()` and `reload()`, so the wrapper
 * always reads the current one.
 */
export class ExpressHttpSession<T extends object = Record<string, unknown>> implements HttpSession<T> {
    private current!: Session & Partial<SessionData>;

    /**
     * Creates the wrapper.
     * @param request The request that has the session.
     */
    constructor(private readonly request: { session?: (Session & Partial<SessionData>) | null }) {}

    /* `destroy()` removes the session of the request: the last one is used, so the wrapper can still be read. */
    private get session(): Session & Partial<SessionData> {
        this.current = this.request.session ?? this.current;
        return this.current;
    }

    get id() {
        return this.session.id;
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
        return new Promise((resolve, reject) => this.session.save((err) => (err ? reject(err) : resolve())));
    }

    reload(): Promise<void> {
        return new Promise((resolve, reject) => this.session.reload((err) => (err ? reject(err) : resolve())));
    }

    regenerate(): Promise<void> {
        return new Promise((resolve, reject) => this.session.regenerate((err) => (err ? reject(err) : resolve())));
    }

    destroy(): Promise<void> {
        return new Promise((resolve, reject) => this.session.destroy((err) => (err ? reject(err) : resolve())));
    }

    async touch(): Promise<void> {
        this.session.touch();
    }
}
