import { ScopedContainerManager } from '@axisparkjs/di';
import { GraphQLObjectType, GraphQLSchema, parse, validate } from 'graphql';
import { createClient } from 'graphql-ws';
import { once } from 'node:events';
import { createServer, IncomingMessage, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { setTimeout } from 'node:timers/promises';
import WebSocket from 'ws';
import { createSchema } from '../../test/schema';
import { GraphQLOperationState } from '../types';
import { GraphiQLPage } from './graphiql-page';
import { GraphQLClientAddress } from './graphql-client-address';
import { GraphQLHttpServer } from './graphql-http-server';
import { GraphQLOperationFactory } from './graphql-operation-factory';
import { GraphQLSubscriptionServer } from './graphql-subscription-server';
import { GraphQLValidationRules } from './graphql-validation-rules';

describe('GraphQLClientAddress', () => {
    const headers = { 'x-forwarded-for': '203.0.113.1, 10.0.0.2' };

    it('trusts no proxy by default', () => {
        expect(new GraphQLClientAddress(undefined).resolve('10.0.0.1', headers)).toBe('10.0.0.1');
        expect(new GraphQLClientAddress(false).resolve('10.0.0.1', headers)).toBe('10.0.0.1');
        expect(new GraphQLClientAddress(true).resolve(undefined, headers)).toBeUndefined();
    });

    it('trusts every proxy, a number of hops, or a list of addresses', () => {
        expect(new GraphQLClientAddress(true).resolve('10.0.0.1', headers)).toBe('203.0.113.1');
        expect(new GraphQLClientAddress(1).resolve('10.0.0.1', headers)).toBe('10.0.0.2');
        expect(new GraphQLClientAddress('loopback, 10.0.0.0/8').resolve('10.0.0.1', headers)).toBe('203.0.113.1');
        expect(new GraphQLClientAddress(['10.0.0.1']).resolve('10.0.0.1', headers)).toBe('10.0.0.2');
    });
});

describe('GraphQLValidationRules and GraphiQLPage', () => {
    const schema = createSchema();

    it('adds the rules of the options to the rules of the specification', () => {
        const custom = jest.fn().mockReturnValue({});
        const base = new GraphQLValidationRules({}).rules;
        const all = new GraphQLValidationRules({ introspection: false, maxDepth: 1, validationRules: [custom] }).rules;

        expect(all).toHaveLength(base.length + 3);
        expect(validate(schema, parse('{ __schema { types { name } } }'), all).map((error) => error.message)[0]).toContain('introspection');
        expect(validate(schema, parse('{ __schema { types { name } } }'), base)).toEqual([]);
        expect(custom).toHaveBeenCalled();
    });

    it('creates the GraphiQL page with or without subscriptions', () => {
        expect(new GraphiQLPage('/graphql').html).toContain('url: "/graphql", subscriptionUrl: undefined');
        expect(new GraphiQLPage('/graphql', '/graphql').html).toContain(`location.host + "/graphql"`);
    });
});

describe('GraphQL servers', () => {
    let schema: GraphQLSchema;
    let operations: GraphQLOperationFactory;
    let states: GraphQLOperationState[];
    const scopedContainerManager = { create: jest.fn(() => ({ id: Math.random() })) };

    const rules = new GraphQLValidationRules({ maxDepth: 3 });
    const address = new GraphQLClientAddress(true);
    const portOf = (server: Server) => (server.address() as AddressInfo).port;
    const post = (url: string, query: string) =>
        fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) }).then(async (response) => ({
            status: response.status,
            body: await response.json()
        }));

    beforeEach(() => {
        states = [];
        schema = createSchema();
        operations = new GraphQLOperationFactory(scopedContainerManager as unknown as ScopedContainerManager);
        const fields = (schema.getType('Query') as GraphQLObjectType).getFields();
        fields.users.resolve = (_parent, _args, state: GraphQLOperationState) => {
            states.push(state);
            return [{ id: '1', name: 'Ada', friends: [] }];
        };
        const events = (schema.getType('Subscription') as GraphQLObjectType).getFields().events;
        events.subscribe = async function* (_parent, _args, state: GraphQLOperationState) {
            states.push(state);
            for (let value = 1; !state.signal.aborted; value++) {
                yield value;
                await setTimeout(10);
            }
        };
        events.resolve = (value) => value;
    });

    it('creates one state per operation', () => {
        const signal = new AbortController().signal;
        const cancel = jest.fn();

        expect(operations.create({ headers: {}, remoteAddress: 'a' }, signal)).toEqual({
            request: { headers: {}, remoteAddress: 'a' },
            scopedContainer: expect.anything(),
            signal
        });
        expect(operations.create({ headers: {}, remoteAddress: 'a' }, signal, cancel).cancel).toBe(cancel);
    });

    it('serves the operations on its own server, and answers 404 on other paths', async () => {
        const server = new GraphQLHttpServer({ schema, path: 'graphql/', rules, address, operations, graphiql: new GraphiQLPage('/graphql') });
        const own = await server.listen(0);
        const url = `http://127.0.0.1:${portOf(own)}`;

        expect(server.path).toBe('/graphql');
        expect(server.server).toBe(own);
        expect(await post(`${url}/graphql?x=1`, '{ users { id name } }')).toEqual({ status: 200, body: { data: { users: [{ id: '1', name: 'Ada' }] } } });
        expect(states[0]).toMatchObject({
            request: { remoteAddress: expect.stringContaining('127.0.0.1'), headers: expect.objectContaining({ 'content-type': 'application/json' }) }
        });
        expect(states[0].signal.aborted).toBe(false);
        expect((await fetch(`${url}/other`)).status).toBe(404);
        expect((await fetch(url.replace('127.0.0.1', 'localhost'))).status).toBe(404);

        const html = await fetch(`${url}/graphql`, { headers: { Accept: 'text/html' } });
        expect(await html.text()).toContain('GraphiQL');
        expect((await post(`${url}/graphql`, '{ users { friends { friends { friends { id } } } } }')).body.errors[0].extensions).toEqual({
            code: 'BAD_USER_INPUT'
        });

        await server.close();
        await server.close();
        expect(server.server).toBeUndefined();
    });

    it('rejects when the port is in use', async () => {
        const first = new GraphQLHttpServer({ schema, path: '/graphql', rules, address, operations });
        const own = await first.listen(0);
        await expect(new GraphQLHttpServer({ schema, path: '/graphql', rules, address, operations }).listen(portOf(own))).rejects.toThrow();
        await first.close();
    });

    it('is mounted on an existing server, without GraphiQL', async () => {
        const existing = createServer((_req, res) => res.end('existing'));
        existing.listen(0);
        await once(existing, 'listening');
        const url = `http://127.0.0.1:${portOf(existing)}`;
        const server = new GraphQLHttpServer({ schema, path: '/api/graphql', rules, address, operations });
        server.mountOn(existing);

        expect(await (await fetch(`${url}/other`)).text()).toBe('existing');
        expect((await fetch(`${url}/api/graphql`, { headers: { Accept: 'text/html' } })).status).not.toBe(200);
        expect((await post(`${url}/api/graphql`, '{ users { id } }')).body).toEqual({ data: { users: [{ id: '1' }] } });

        await server.close();
        expect(await (await fetch(`${url}/api/graphql`)).text()).toBe('existing');
        existing.close();
    });

    it('answers 500 when the handler fails', async () => {
        const server = new GraphQLHttpServer({ schema, path: '/graphql', rules, address, operations });
        const own = await server.listen(0);
        (server as any).handler = jest.fn().mockRejectedValueOnce(new Error('Broken')).mockRejectedValueOnce('text');
        const url = `http://127.0.0.1:${portOf(own)}/graphql`;

        expect(await post(url, '{ users { id } }')).toEqual({ status: 500, body: { errors: [{ message: 'Broken' }] } });
        expect(await post(url, '{ users { id } }')).toEqual({ status: 500, body: { errors: [{ message: 'Internal server error' }] } });

        (server as any).handler = jest.fn(async (_req: IncomingMessage, res: any) => {
            res.writeHead(200);
            throw new Error('After headers');
        });
        const response = await fetch(url, { method: 'POST' });
        expect(response.status).toBe(200);
        await server.close();
    });

    it('serves the subscriptions over WebSocket and aborts their signal when they complete', async () => {
        const existing = createServer();
        existing.listen(0);
        await once(existing, 'listening');
        const url = `ws://127.0.0.1:${portOf(existing)}/graphql`;
        const server = new GraphQLSubscriptionServer({ schema, path: '/graphql/', rules, address, operations, connectionInitWaitTimeout: 1000 });
        server.attach(existing);
        const client = createClient({ url, webSocketImpl: WebSocket, connectionParams: { token: 't' }, retryAttempts: 0 });

        const events = await new Promise<unknown[]>((resolve, reject) => {
            const received: unknown[] = [];
            const unsubscribe = client.subscribe(
                { query: 'subscription { events }' },
                {
                    next: (event) => {
                        received.push(event);
                        if (received.length === 2) {
                            unsubscribe();
                            resolve(received);
                        }
                    },
                    error: reject,
                    complete: () => resolve(received)
                }
            );
        });
        await setTimeout(50);

        expect(events).toEqual([{ data: { events: 1 } }, { data: { events: 2 } }]);
        expect(states[0].request).toEqual(expect.objectContaining({ remoteAddress: expect.stringContaining('127.0.0.1'), connectionParams: { token: 't' } }));
        expect(states[0].signal.aborted).toBe(true);
        expect(typeof states[0].cancel).toBe('function');

        const validation = await new Promise((resolve) => {
            client.subscribe({ query: '{ users { friends { friends { friends { id } } } } }' }, { next: resolve, error: resolve, complete: () => undefined });
        });
        expect(validation).toEqual([expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } })]);

        const pending = new Promise<unknown>((resolve) => {
            client.subscribe({ query: 'subscription { events }' }, { next: () => undefined, error: resolve, complete: () => resolve('complete') });
        });
        await setTimeout(30);
        await server.close();
        await pending;
        await setTimeout(20);
        expect(states[1].signal.aborted).toBe(true);

        await client.dispose();
        await server.close();
        existing.close();
    });
});
