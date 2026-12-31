import { AxiSparkCore } from '@axisparkjs/core';
import { HttpPlugin } from '@axisparkjs/http';
import { app as appExpress } from '@axisparkjs/samples/sessions-and-cookies/src/app-express';
import { app as appFasitfy } from '@axisparkjs/samples/sessions-and-cookies/src/app-fastify';
import { ExpressHttpAdapter } from '@axisparkjs/http-express';
import { FastifyHttpAdapter } from '@axisparkjs/http-fastify';
import { E2eTestFactory } from './support/e2e-test-factory';

describe.each([
    { name: 'Express', app: appExpress },
    { name: 'Fastify', app: appFasitfy }
])('Sessions and Cookies App ($name)', ({ app, name }) => {
    let axiSparkCore: AxiSparkCore;

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({
            app
        });
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    it('should create an instance of AxiSparkTestCore', () => {
        expect(axiSparkCore).toBeInstanceOf(AxiSparkCore);
    });

    it('should create the app with Sessions and Cookies plugin', async () => {
        const plugins = axiSparkCore.used();
        expect(plugins).toHaveLength(1);
        expect(plugins).toStrictEqual([
            {
                type: HttpPlugin,
                options: expect.objectContaining({
                    adapter: name === 'Express' ? ExpressHttpAdapter : FastifyHttpAdapter,
                    plugin: HttpPlugin,
                    port: E2eTestFactory.port,
                    cookies: true,
                    session: true
                })
            }
        ]);
    });

    it('should handle GET requests to /sessions and sessionId to be defined', async () => {
        const response = await fetch(`${E2eTestFactory.url}/sessions`, {
            method: 'GET'
        });
        expect(response.status).toBe(200);
        expect(await response.text()).toBeDefined();
    });

    it('should handle 2 GET requests to /sessions and sessionId to be the same', async () => {
        const response1 = await fetch(`${E2eTestFactory.url}/sessions`, {
            method: 'GET'
        });
        expect(response1.status).toBe(200);
        const sessionId1 = await response1.text();
        expect(sessionId1).toBeDefined();

        const response2 = await fetch(`${E2eTestFactory.url}/sessions`, {
            method: 'GET',
            headers: {
                Cookie: response1.headers.get('set-cookie') ?? ''
            }
        });
        expect(response2.status).toBe(200);
        const sessionId2 = await response2.text();
        expect(sessionId2).toBeDefined();

        expect(sessionId1).toEqual(sessionId2);
    });

    it('should handle POST requests to /sessions/data and set session data', async () => {
        const response1 = await fetch(`${E2eTestFactory.url}/sessions/data`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ data: 'test' })
        });
        expect(response1.status).toBe(201);
        const sessionData1 = await response1.json();
        expect(sessionData1).toEqual({ data: 'test' });

        const response2 = await fetch(`${E2eTestFactory.url}/sessions/data`, {
            method: 'GET',
            headers: {
                Cookie: response1.headers.get('set-cookie') ?? ''
            }
        });
        expect(response2.status).toBe(200);
        const sessionData2 = await response2.json();
        expect(sessionData2).toEqual({ data: 'test' });
    });

    it('should handle DELETE requests to /sessions/data and delete session data', async () => {
        const response1 = await fetch(`${E2eTestFactory.url}/sessions/data`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ data: 'test' })
        });
        expect(response1.status).toBe(201);
        const sessionData1 = await response1.json();
        expect(sessionData1).toEqual({ data: 'test' });

        const response2 = await fetch(`${E2eTestFactory.url}/sessions/data`, {
            method: 'DELETE',
            headers: {
                Cookie: response1.headers.get('set-cookie') ?? ''
            }
        });
        expect(response2.status).toBe(204);
    });

    it('should handle GET requests to /sessions/data and return undefined if no session data', async () => {
        const response = await fetch(`${E2eTestFactory.url}/sessions/data`, {
            method: 'GET'
        });
        expect(response.status).toBe(200);
        const sessionData = await response.bytes();
        expect(sessionData.length).toBe(0);
    });

    describe('regenerate and reload', () => {
        const cookieOf = (response: Response) => (response.headers.get('set-cookie') ?? '').split(';')[0];
        const call = (path: string, method: string, cookie = '', body?: unknown) =>
            fetch(`${E2eTestFactory.url}/sessions/${path}`, {
                method,
                headers: { Cookie: cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
                body: body ? JSON.stringify(body) : undefined
            });

        it('should keep the data written after regenerate() in the new session', async () => {
            const visit = await call('data', 'POST', '', { data: 'before the login' });
            const oldCookie = cookieOf(visit);
            const { id: oldId } = (await (await call('me', 'GET', oldCookie)).json()) as { id: string };

            const login = await call('login', 'POST', oldCookie, { user: 'pablo' });
            const { id } = (await login.json()) as { id: string };
            const cookie = cookieOf(login);

            expect(id).not.toBe(oldId);
            expect(cookie).not.toBe(oldCookie);
            expect(await (await call('me', 'GET', cookie)).json()).toEqual({ id, user: 'pablo' });
            expect(await (await call('me', 'GET', oldCookie)).json()).toEqual({ id: expect.not.stringMatching(oldId), user: null });
        });

        it('should read the session again from the store with reload(), with the same id and data', async () => {
            const login = await call('login', 'POST', '', { user: 'pablo' });
            const { id } = (await login.json()) as { id: string };
            const cookie = cookieOf(login);

            expect(await (await call('reload', 'POST', cookie)).json()).toEqual({ id, user: 'pablo' });
            expect(await (await call('me', 'GET', cookie)).json()).toEqual({ id, user: 'pablo' });
        });
    });

    it('should handle GET requests to /cookies and return cookies', async () => {
        const response = await fetch(`${E2eTestFactory.url}/cookies`, {
            method: 'GET'
        });
        expect(response.status).toBe(200);
        const cookies = await response.json();
        expect(cookies).toEqual({});
    });

    it('should handle POST requests to /cookies and set a cookie', async () => {
        const response1 = await fetch(`${E2eTestFactory.url}/cookies`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ name: 'testCookie', value: 'testValue' })
        });
        expect(response1.status).toBe(201);

        const response2 = await fetch(`${E2eTestFactory.url}/cookies`, {
            method: 'GET',
            headers: {
                Cookie: response1.headers.get('set-cookie') ?? ''
            }
        });
        expect(response2.status).toBe(200);
        const cookies = await response2.json();
        expect(cookies).toEqual(expect.objectContaining({ testCookie: 'testValue' }));
    });

    it('should handle DELETE requests to /cookies/:name and delete a cookie', async () => {
        const response1 = await fetch(`${E2eTestFactory.url}/cookies`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ name: 'testCookie', value: 'testValue' })
        });
        expect(response1.status).toBe(201);

        const response2 = await fetch(`${E2eTestFactory.url}/cookies/testCookie`, {
            method: 'DELETE',
            headers: {
                Cookie: response1.headers.get('set-cookie') ?? ''
            }
        });
        expect(response2.status).toBe(204);

        const response3 = await fetch(`${E2eTestFactory.url}/cookies`, {
            method: 'GET',
            headers: {
                Cookie: response2.headers.get('set-cookie') ?? ''
            }
        });
        expect(response3.status).toBe(200);
        const cookies: any = await response3.json();
        expect(cookies.testCookie).toBe('');
    });

    afterAll(async () => {
        await axiSparkCore.destroy();
    });
});
