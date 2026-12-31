import { AxiSparkCore } from '@axisparkjs/core';
import { app as appExpress } from '@axisparkjs/samples/sessions-and-cookies/src/app-express';
import { app as appFastify } from '@axisparkjs/samples/sessions-and-cookies/src/app-fastify';
import { E2eTestFactory } from './support/e2e-test-factory';

describe.each([
    { name: 'Express', app: appExpress },
    { name: 'Fastify', app: appFastify }
])('Sessions with saveUninitialized: false ($name)', ({ app }) => {
    let axiSparkCore: AxiSparkCore;

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({ app });
        const options = axiSparkCore.used()[0].options as any;
        options.sessionOptions = { ...options.sessionOptions, saveUninitialized: false };
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    afterAll(async () => {
        await axiSparkCore.destroy();
    });

    it.each([
        ['a handler that does not use the session', 'GET', '/cookies'],
        ['a handler that only reads the session', 'GET', '/sessions/data'],
        ['a handler that deletes a missing value', 'DELETE', '/sessions/data']
    ])('should not create a session for %s', async (_case, method, path) => {
        const response = await fetch(`${E2eTestFactory.url}${path}`, { method });

        expect(response.ok).toBe(true);
        expect(response.headers.get('set-cookie')).toBeNull();
    });

    it('should create the session with the first value', async () => {
        const created = await fetch(`${E2eTestFactory.url}/sessions/data`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: 'test' })
        });
        const cookie = created.headers.get('set-cookie') ?? '';
        expect(cookie).not.toBe('');

        const read = await fetch(`${E2eTestFactory.url}/sessions/data`, { headers: { Cookie: cookie } });
        expect(await read.json()).toEqual({ data: 'test' });
    });
});
