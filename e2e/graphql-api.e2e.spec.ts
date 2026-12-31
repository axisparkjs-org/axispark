import { AxiSparkCore } from '@axisparkjs/core';
import { GraphQLPlugin } from '@axisparkjs/graphql';
import { app as appExpress } from '@axisparkjs/samples/graphql-api/src/app-express';
import { app as appFastify } from '@axisparkjs/samples/graphql-api/src/app-fastify';
import { app as appStandalone } from '@axisparkjs/samples/graphql-api/src/app-standalone';
import { stats, users } from '@axisparkjs/samples/graphql-api/src/users';
import { Client as McpClient, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Client, createClient } from 'graphql-ws';
import { setTimeout } from 'node:timers/promises';
import WebSocket from 'ws';
import { E2eTestFactory } from './support/e2e-test-factory';

interface GraphQLBody {
    data?: Record<string, unknown> | null;
    errors?: { message: string; path?: string[]; extensions?: Record<string, unknown> }[];
}

const wsUrl = (url: string) => url.replace('http://', 'ws://');

describe.each([
    { name: 'Express', app: appExpress, path: '/api/graphql' },
    { name: 'Fastify', app: appFastify, path: '/api/graphql' }
])('GraphQL API App ($name)', ({ app, path }) => {
    const url = `${E2eTestFactory.url}${path}`;
    let axiSparkCore: AxiSparkCore;
    let client: Client;

    const query = async (body: { query: string; variables?: Record<string, unknown> }, headers: Record<string, string> = {}) => {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/graphql-response+json', ...headers },
            body: JSON.stringify(body)
        });
        return { status: response.status, body: (await response.json()) as GraphQLBody };
    };

    const subscribe = (payload: { query: string; variables?: Record<string, unknown> }, take: number) =>
        new Promise<unknown[]>((resolve, reject) => {
            const events: unknown[] = [];
            const unsubscribe = client.subscribe(payload, {
                next: (event) => {
                    events.push(event);
                    if (events.length === take) {
                        unsubscribe();
                        resolve(events);
                    }
                },
                error: reject,
                complete: () => resolve(events)
            });
        });

    beforeAll(async () => {
        // The samples share their data: remove the users created by the previous app.
        users.splice(2);
        axiSparkCore = E2eTestFactory.create({ app });
        await axiSparkCore.init();
        await axiSparkCore.run();
        client = createClient({ url: wsUrl(url), webSocketImpl: WebSocket, connectionParams: { token: 'secret' }, lazy: true, retryAttempts: 0 });
    });

    afterAll(async () => {
        await client.dispose();
        await axiSparkCore.destroy();
    });

    it('should register the GraphQL plugin', () => {
        expect(axiSparkCore.used()).toEqual(
            expect.arrayContaining([{ type: GraphQLPlugin, options: expect.objectContaining({ plugin: GraphQLPlugin, useHttpPluginServer: true }) }])
        );
    });

    it('should resolve a query with its fields, loading the posts in one batch', async () => {
        const before = stats.batches;
        const { status, body } = await query({ query: '{ users { id name posts { title } } }' });

        expect(status).toBe(200);
        expect(body).toEqual({
            data: {
                users: [
                    { id: '1', name: 'Ada', posts: [{ title: 'Notes on the Analytical Engine' }] },
                    { id: '2', name: 'Grace', posts: [{ title: 'The first compiler' }, { title: 'COBOL' }] }
                ]
            }
        });
        expect(stats.batches - before).toBe(1);
    });

    it('should resolve a query with variables over GET', async () => {
        const response = await fetch(
            `${url}?query=${encodeURIComponent('query ($id: ID!) { user(id: $id) { name } }')}&variables=${encodeURIComponent('{"id":"2"}')}`
        );

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ data: { user: { name: 'Grace' } } });
    });

    it('should return the errors with their path and code, next to the partial data', async () => {
        const { body } = await query({ query: '{ users { id } user(id: "9") { name } fail unauthorized notResolved }' });

        expect(body.data).toEqual({ users: [{ id: '1' }, { id: '2' }], user: null, fail: null, unauthorized: null, notResolved: null });
        expect(body.errors).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ message: 'User 9 not found', path: ['user'], extensions: { code: 'NOT_FOUND' } }),
                expect.objectContaining({ message: 'Internal server error', path: ['fail'], extensions: { code: 'INTERNAL_SERVER_ERROR' } }),
                expect.objectContaining({ message: 'Not here', path: ['unauthorized'], extensions: { code: 'UNAUTHENTICATED' } })
            ])
        );
        expect(body.errors).toHaveLength(3);
    });

    it('should validate the arguments with the pipes', async () => {
        const invalid = await query({ query: 'mutation { createUser(input: { name: "A" }) { id } }' });
        const valid = await query({ query: 'mutation { createUser(input: { name: "Linus" }) { name posts { id } } }' });

        expect(invalid.body.errors?.[0]).toEqual(expect.objectContaining({ path: ['createUser'], extensions: { code: 'BAD_USER_INPUT' } }));
        expect(valid.body).toEqual({ data: { createUser: { name: 'Linus', posts: [] } } });
    });

    it('should apply the guards', async () => {
        const denied = await query({ query: '{ me { name } }' });
        const allowed = await query({ query: '{ me { name } }' }, { Authorization: 'Bearer secret' });

        expect(denied.body).toEqual({
            data: { me: null },
            errors: [expect.objectContaining({ message: 'Missing or invalid token', extensions: { code: 'UNAUTHENTICATED' } })]
        });
        expect(allowed.body).toEqual({ data: { me: { name: 'Ada' } } });
    });

    it('should not return the cached value of a user to another one', async () => {
        const ask = async (field: string, token: string) => (await query({ query: `{ ${field} }` }, { Authorization: token })).body.data?.[field] as string;

        // The anonymous value is cached, and it is not returned to the authenticated users either.
        await query({ query: '{ currentUser }' });
        expect(await ask('currentUser', 'Ada')).toBe('user Ada');
        expect(await ask('currentUser', 'Grace')).toBe('user Grace');
        // The parameters of the WebSocket connection are credentials too.
        expect(await subscribe({ query: '{ currentUser }' }, 1)).toEqual([{ data: { currentUser: 'user secret' } }]);
        expect((await query({ query: '{ currentUser }' })).body.data).toEqual({ currentUser: 'user anonymous' });

        const first = await ask('lastAccess', 'Ada');
        expect(await ask('lastAccess', 'Grace')).toMatch(/^Grace at/);
        expect(await ask('lastAccess', 'Ada')).toBe(first);
    });

    it('should apply the timeouts', async () => {
        const { body } = await query({ query: '{ slow }' });

        expect(body.errors?.[0]).toEqual(expect.objectContaining({ message: 'Request timed out after 50ms', extensions: { code: 'TIMEOUT' } }));
    });

    it('should apply the rate limits', async () => {
        const results = [];
        for (let i = 0; i < 3; i++) results.push(await query({ query: '{ limited }' }));

        expect(results.slice(0, 2).map((result) => result.body)).toEqual([{ data: { limited: 'ok' } }, { data: { limited: 'ok' } }]);
        expect(results[2].body.errors?.[0].extensions).toEqual({ code: 'RATE_LIMITED', retryAfterMs: expect.any(Number) });
    });

    it('should reject the documents deeper than maxDepth', async () => {
        const allowed = await query({ query: '{ users { posts { author { posts { title } } } } }' });
        const { status, body } = await query({ query: '{ users { posts { author { posts { author { name } } } } } }' });
        const introspection = await query({ query: '{ __schema { types { fields { type { ofType { ofType { name } } } } } } }' });

        expect(allowed.body.errors).toBeUndefined();
        expect(status).toBe(400);
        expect(body.errors).toEqual([
            expect.objectContaining({ message: 'The operation has a depth of 6, deeper than the maximum of 5', extensions: { code: 'BAD_USER_INPUT' } })
        ]);
        expect(introspection.body.errors).toBeUndefined();
    });

    it('should serve GraphiQL to the browsers', async () => {
        const response = await fetch(url, { headers: { Accept: 'text/html' } });

        expect(response.status).toBe(200);
        expect(await response.text()).toContain('GraphiQL');
    });

    it('should stream the subscriptions over WebSocket', async () => {
        expect(await subscribe({ query: 'subscription { countdown(from: 2) }' }, 3)).toEqual([
            { data: { countdown: 2 } },
            { data: { countdown: 1 } },
            { data: { countdown: 0 } }
        ]);
    });

    it('should abort the signal of a subscription when the client completes it', async () => {
        const events = await subscribe({ query: 'subscription { ticks }' }, 2);
        await setTimeout(100);

        expect(events).toEqual([{ data: { ticks: 1 } }, { data: { ticks: 2 } }]);
        expect((await query({ query: '{ wasCancelled }' })).body).toEqual({ data: { wasCancelled: true } });
    });

    it('should apply the guards to the subscriptions with the connection parameters', async () => {
        const anonymous = createClient({ url: wsUrl(url), webSocketImpl: WebSocket, lazy: true, retryAttempts: 0 });
        const result = await new Promise<unknown>((resolve) => {
            anonymous.subscribe({ query: 'subscription { ticks }' }, { next: resolve, error: resolve, complete: () => resolve(undefined) });
        });
        await anonymous.dispose();

        expect(result).toEqual({
            errors: [expect.objectContaining({ message: 'Missing or invalid token', extensions: { code: 'UNAUTHENTICATED' } })]
        });
    });

    it('should serve the MCP server on the same server', async () => {
        const mcp = new McpClient({ name: 'e2e-client', version: '1.0.0' });
        await mcp.connect(new StreamableHTTPClientTransport(new URL(`${E2eTestFactory.url}/api/mcp`)));
        const result = await mcp.callTool({ name: 'users.count', arguments: {} });
        await mcp.close();

        expect(result.structuredContent ?? JSON.parse((result.content as { text: string }[])[0].text)).toEqual({ count: users.length });
    });

    it('should serve the REST controller and the WebSocket gateway on the same server', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/users/1`);
        const socket = new WebSocket(`${wsUrl(E2eTestFactory.url)}/ws`);
        await new Promise((resolve, reject) => socket.once('open', resolve).once('error', reject));
        const reply = new Promise<string>((resolve) => socket.once('message', (data) => resolve(String(data))));
        socket.send(JSON.stringify({ event: 'echo', data: { hello: 'world' }, id: 1 }));

        expect(await response.json()).toEqual({ id: '1', name: 'Ada' });
        expect(JSON.parse(await reply)).toEqual({ event: 'ack', id: 1, data: { hello: 'world' } });
        socket.close();
    });
});

describe('GraphQL API App (standalone)', () => {
    const url = `${E2eTestFactory.url}/graphql`;
    let axiSparkCore: AxiSparkCore;

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({ app: appStandalone });
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    afterAll(async () => {
        await axiSparkCore.destroy();
    });

    it('should serve the endpoint on its own port', async () => {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: '{ user(id: "1") { name } }' })
        });

        expect(await response.json()).toEqual({ data: { user: { name: 'Ada' } } });
    });

    it('should answer other paths with 404', async () => {
        expect((await fetch(`${E2eTestFactory.url}/other`)).status).toBe(404);
    });

    it('should disable the introspection', async () => {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/graphql-response+json' },
            body: JSON.stringify({ query: '{ __schema { queryType { name } } }' })
        });

        expect(response.status).toBe(400);
        expect(((await response.json()) as GraphQLBody).errors?.[0].message).toContain('introspection');
    });
});
