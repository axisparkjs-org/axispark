import { HttpSession } from '@axisparkjs/http';
import { FastifySessionObject } from '@fastify/session';

/** The data of the sessions without values. It is frozen because every session shares it. */
const EMPTY_DATA = Object.freeze({});

export class FastifyHttpSession<T extends object = Record<string, unknown>> implements HttpSession<T> {
    constructor(private readonly session: FastifySessionObject) {}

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
        return this.session.regenerate().then(() => undefined);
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
