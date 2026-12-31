import { HttpSession } from '@axisparkjs/http';
import { Session, SessionData } from 'express-session';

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
        (this.current as any).data ??= {};
        return this.current;
    }

    get id() {
        return this.session.id;
    }

    get data(): Readonly<T> {
        return (this.session as any)['data'] as unknown as T;
    }

    get<K extends keyof T>(key: K): T[K] | undefined {
        return (this.session as any)['data'][key];
    }

    set<K extends keyof T>(key: K, value: T[K]): void {
        (this.session as any)['data'][key] = value;
    }

    has<K extends keyof T>(key: K): boolean {
        return key in (this.session as any)['data'];
    }

    delete<K extends keyof T>(key: K): boolean {
        return delete (this.session as any)['data'][key];
    }

    clear(): void {
        for (const key of Object.keys((this.session as any)['data'])) {
            delete (this.session as any)['data'][key];
        }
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
