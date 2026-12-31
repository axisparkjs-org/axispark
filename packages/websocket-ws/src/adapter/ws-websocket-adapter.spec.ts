import { once } from 'node:events';
import { createServer, get, Server } from 'node:http';
import { AddressInfo, connect } from 'node:net';
import { WebSocketConnection, WebSocketContext } from '@axisparkjs/websocket';
import { WebSocket } from 'ws';
import type { WsWebSocketPluginOptions } from '../plugin/ws-websocket-plugin-options';
import { WsWebSocketAdapter } from './ws-websocket-adapter';

type Context = Pick<WebSocketContext, 'connection' | 'message'>;

describe('WsWebSocketAdapter', () => {
    const logger = { warn: jest.fn(), error: jest.fn() };
    let adapter: WsWebSocketAdapter;
    let httpServer: Server | undefined;
    let clients: WebSocket[];

    const event = (namespace: string, name: string | RegExp, handler: (context: Context) => unknown) => ({ namespace, event: name, handler }) as any;

    const start = async (events: any[], options: Partial<WsWebSocketPluginOptions> = {}) => {
        adapter = new WsWebSocketAdapter({ path: '/ws', port: 0, useHttpPluginServer: false, ...options } as any, logger as any);
        adapter.initialize(httpServer);
        adapter.registerEvents(events);
        await adapter.start();
    };

    const port = () => ((adapter as any).server.address() as AddressInfo).port;

    const open = (path = '/ws', options = {}) => {
        const client = new WebSocket(`ws://localhost:${port()}${path}`, options);
        clients.push(client);
        return client;
    };

    const connected = async (path?: string, options?: object) => {
        const client = open(path, options);
        await once(client, 'open');
        return client;
    };

    const send = (client: WebSocket, envelope: unknown) => client.send(JSON.stringify(envelope));
    const next = async (client: WebSocket) => JSON.parse((await once(client, 'message'))[0].toString());
    const rejected = async (client: WebSocket) => (await once(client, 'error'))[0].message;

    beforeEach(() => {
        jest.clearAllMocks();
        clients = [];
        httpServer = undefined;
    });

    afterEach(async () => {
        for (const client of clients) client.on('error', () => undefined).terminate();
        await adapter.stop();
        if (httpServer?.listening) await new Promise((resolve) => httpServer?.close(resolve));
    });

    describe('messages', () => {
        it('dispatches the messages to the exact and regular expression events, and acknowledges them once', async () => {
            const pattern = /^user:/g;
            pattern.lastIndex = 3;
            const other = jest.fn();
            const exact = jest.fn(({ message }: Context) => message?.ack?.({ got: message.data }));
            const regex = jest.fn(({ message }: Context) => message?.ack?.('second'));
            const events = [event('/', 'user:created', exact), event('/', pattern, regex), event('/', 'other', other)];
            await start(events);
            const client = await connected();

            send(client, { event: 'user:created', data: { id: 1 }, id: 7 });

            expect(await next(client)).toEqual({ event: 'ack', id: 7, data: { got: { id: 1 } } });
            expect(regex).toHaveBeenCalledTimes(1);
            expect(pattern.lastIndex).toBe(3);
            expect(other).not.toHaveBeenCalled();
            expect(adapter.getRegisteredEvents()).toEqual(events);
        });

        it('logs and ignores the invalid messages, and keeps the connection open', async () => {
            await start([event('/', 'ping', ({ connection }) => connection.emit('pong'))]);
            const client = await connected();

            client.send('not json');
            send(client, { data: 1 });
            send(client, { event: 'unknown', id: 1 });
            send(client, { event: 'ping' });

            expect(await next(client)).toEqual({ event: 'pong' });
            expect(logger.warn).toHaveBeenCalledTimes(2);
        });

        it('logs the errors of the handlers', async () => {
            const error = new Error('Failed');
            await start([event('/', 'fail', () => Promise.reject(error)), event('/', 'ping', ({ connection }) => connection.emit('pong'))]);
            const client = await connected();

            send(client, { event: 'fail' });
            send(client, { event: 'ping' });
            await next(client);

            expect(logger.error).toHaveBeenCalledWith("Error handling the WebSocket event 'fail'", error);
        });

        it('closes the connections that send a message bigger than maxPayload', async () => {
            await start([event('/', 'ping', jest.fn())], { maxPayload: 50 });
            const client = await connected();

            send(client, { event: 'ping', data: 'x'.repeat(100) });

            expect((await once(client, 'close'))[0]).toBe(1009);
            expect(logger.warn).toHaveBeenCalledTimes(1);
        });

        it('compresses the messages only with perMessageDeflate', async () => {
            await start([event('/', 'ping', jest.fn())], { perMessageDeflate: true });

            expect((await connected()).extensions).toContain('permessage-deflate');
        });
    });

    describe('connections', () => {
        it('runs the connection events when the connection is open, before its messages', async () => {
            const calls: string[] = [];
            let release = () => {};
            const gate = new Promise<void>((resolve) => (release = resolve));
            await start([
                event('/', 'connection', async ({ connection, message }) => {
                    expect(message).toBeUndefined();
                    connection.emit('welcome', connection.id);
                    await gate;
                    calls.push('connection');
                }),
                event('/', /./, ({ message, connection }) => {
                    calls.push(message?.data as string);
                    if (message?.data === 'third') connection.emit('done');
                })
            ]);
            const client = open();
            expect((await next(client)).event).toBe('welcome');

            send(client, { event: 'a', data: 'first' });
            send(client, { event: 'a', data: 'second' });
            await new Promise((resolve) => setTimeout(resolve, 30));
            expect(calls).toEqual([]);
            release();
            send(client, { event: 'a', data: 'third' });
            await next(client);

            expect(calls).toEqual(['connection', 'first', 'second', 'third']);
        });

        it('closes with the code and the reason, and ignores the messages received later', async () => {
            const handler = jest.fn();
            await start([
                event('/', 'connection', async ({ connection }) => {
                    await new Promise((resolve) => setTimeout(resolve, 30));
                    connection.close(4001, 'Unauthorized');
                }),
                event('/', 'message', handler)
            ]);
            const client = await connected();
            send(client, { event: 'message' });

            const [code, reason] = await once(client, 'close');

            expect([code, reason.toString()]).toEqual([4001, 'Unauthorized']);
            expect(handler).not.toHaveBeenCalled();
        });

        it('closes with the code 1000 by default', async () => {
            await start([event('/', 'connection', ({ connection }) => connection.close())]);

            expect((await once(open(), 'close'))[0]).toBe(1000);
        });

        it('aborts the signal and leaves the rooms when the client disconnects', async () => {
            let connection!: WebSocketConnection;
            await start([
                event('/', 'connection', (context) => {
                    connection = context.connection;
                    connection.join('room');
                })
            ]);
            const client = await connected();
            expect(connection).toMatchObject({ connected: true, namespace: '/', rooms: [connection.id, 'room'] });
            expect(connection.signal?.aborted).toBe(false);

            client.close();
            await once(connection.signal as AbortSignal, 'abort');
            await new Promise((resolve) => setImmediate(resolve));
            connection.join('late');
            connection.emit('late');

            expect(connection.connected).toBe(false);
            expect(connection.rooms).toEqual([]);
        });

        it('resolves the client address through the trusted proxies', async () => {
            const addresses: (string | undefined)[] = [];
            await start([event('/', 'connection', ({ connection }) => addresses.push(connection.remoteAddress))], { trustProxy: true });

            await connected('/ws', { headers: { 'X-Forwarded-For': '203.0.113.7' } });

            expect(addresses).toEqual(['203.0.113.7']);
        });
    });

    describe('namespaces and rooms', () => {
        it('selects the namespace with the path', async () => {
            const reply = ({ connection }: Context) => connection.emit('namespace', connection.namespace);
            await start([event('/', 'connection', reply), event('/chat', 'connection', reply)]);

            expect((await next(open('/ws'))).data).toBe('/');
            expect((await next(open('/ws/?token=1'))).data).toBe('/');
            expect((await next(open('/ws/chat?token=1'))).data).toBe('/chat');
            expect(await rejected(open('/ws/unknown'))).toContain('404');
            expect(await rejected(open('/other'))).toContain('404');
        });

        it('supports the root path', async () => {
            const reply = ({ connection }: Context) => connection.emit('namespace', connection.namespace);
            await start([event('/', 'connection', reply), event('/chat', 'connection', reply)], { path: '/' });

            expect((await next(open('/'))).data).toBe('/');
            expect((await next(open('/chat'))).data).toBe('/chat');
        });

        it('broadcasts to the other connections of a room of the namespace', async () => {
            const events = (namespace: string) => [
                event(namespace, 'join', ({ connection, message }) => {
                    connection.join('room');
                    message?.ack?.(true);
                }),
                event(namespace, 'leave', ({ connection, message }) => {
                    connection.leave('room');
                    message?.ack?.(true);
                }),
                event(namespace, 'say', ({ connection, message }) => {
                    connection.broadcast('room', 'said', message?.data);
                    message?.ack?.(true);
                })
            ];
            await start([...events('/'), ...events('/chat')]);
            const received: any[][] = [[], [], [], []];
            const sockets = [await connected(), await connected(), await connected(), await connected('/ws/chat')];
            const ask = async (client: WebSocket, name: string, data?: unknown) => {
                send(client, { event: name, data, id: 1 });
                await next(client);
            };
            await ask(sockets[0], 'join');
            await ask(sockets[1], 'join');
            await ask(sockets[2], 'join');
            await ask(sockets[2], 'leave');
            await ask(sockets[3], 'join');
            sockets.forEach((client, index) => client.on('message', (data) => received[index].push(JSON.parse(data.toString()))));

            const said = once(sockets[1], 'message');
            await ask(sockets[0], 'say', 'hi');
            await said;
            await new Promise((resolve) => setTimeout(resolve, 30));

            expect(received).toEqual([[{ event: 'ack', id: 1, data: true }], [{ event: 'said', data: 'hi' }], [], []]);
        });
    });

    describe('heartbeat', () => {
        const connections = () => (adapter as any).webSocketServer.clients.size;

        it('closes the connections that do not answer the pings', async () => {
            await start([event('/', 'ping', jest.fn())], { heartbeatInterval: 40 });
            const alive = await connected();
            const dead = await connected('/ws', { autoPong: false });

            expect((await once(dead, 'close'))[0]).toBe(1006);
            await new Promise((resolve) => setTimeout(resolve, 100));

            expect(alive.readyState).toBe(WebSocket.OPEN);
            expect(connections()).toBe(1);
        });

        it('is disabled with 0', async () => {
            await start([event('/', 'ping', jest.fn())], { heartbeatInterval: 0 });
            const client = await connected('/ws', { autoPong: false });
            const ping = jest.fn();
            client.on('ping', ping);

            await new Promise((resolve) => setTimeout(resolve, 50));

            expect(ping).not.toHaveBeenCalled();
            expect(connections()).toBe(1);
        });
    });

    it('uses the default options without the options factory', async () => {
        await start([event('/', 'ping', jest.fn())], { path: undefined });

        await connected('/websocket');

        expect((adapter as any).webSocketServer.options).toMatchObject({ maxPayload: 1024 * 1024, perMessageDeflate: false });
        expect((adapter as any).heartbeat.interval).toBe(30_000);
    });

    describe('server', () => {
        const listen = async () => {
            httpServer = createServer((_request, response) => response.end('http'));
            await new Promise<void>((resolve) => httpServer?.listen(0, resolve));
        };

        it('answers the HTTP requests to its own server with a 426 status', async () => {
            await start([]);

            const [response] = await once(get(`http://localhost:${port()}/ws`), 'response');
            response.resume();

            expect(response.statusCode).toBe(426);
        });

        it('rejects when the port is in use', async () => {
            await listen();
            const used = (httpServer?.address() as AddressInfo).port;

            await expect(start([], { port: used })).rejects.toMatchObject({ code: 'EADDRINUSE' });
        });

        it('shares the server of the HTTP plugin and does not close it', async () => {
            await listen();
            await start([event('/', 'ping', jest.fn())], { useHttpPluginServer: true });
            const client = await connected();

            const closed = once(client, 'close');
            await adapter.stop();

            expect((await closed)[0]).toBe(1001);
            expect(httpServer?.listening).toBe(true);
            expect(httpServer?.listenerCount('upgrade')).toBe(0);
        });

        it('leaves the paths of other listeners of the shared server to them', async () => {
            await listen();
            httpServer?.on('upgrade', (request, socket) => {
                if (request.url === '/other') socket.end('HTTP/1.1 418 Teapot\r\nConnection: close\r\n\r\n');
            });
            await start([event('/', 'ping', jest.fn())], { useHttpPluginServer: true });

            expect(await rejected(open('/other'))).toContain('418');
            expect(await rejected(open('/ws/unknown'))).toContain('404');
        });

        it('survives the clients that disconnect during a rejected upgrade', async () => {
            await start([event('/', 'ping', jest.fn())]);
            const socket = connect(port(), 'localhost');
            const upgrade = once((adapter as any).server, 'upgrade');
            socket.write('GET /ws/no HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
            const [, serverSocket] = await upgrade;

            serverSocket.emit('error', new Error('ECONNRESET'));

            expect(serverSocket.destroyed).toBe(true);
            socket.destroy();
        });

        it('stops without errors when it was not initialized', async () => {
            await expect(new WsWebSocketAdapter({} as any, {} as any).stop()).resolves.toBeUndefined();
        });

        it('closes the connections with the code 1001 and the server when it stops', async () => {
            await start([event('/', 'ping', jest.fn())]);
            const client = await connected();
            const closed = once(client, 'close');

            await adapter.stop();

            const [code, reason] = await closed;
            expect([code, reason.toString()]).toEqual([1001, 'Server shutting down']);
            expect((adapter as any).server.listening).toBe(false);
        });

        it('terminates the connections that do not answer the close', async () => {
            (WsWebSocketAdapter as any).FORCE_CLOSE_TIMEOUT = 30;
            await start([event('/', 'ping', jest.fn())]);
            const client = await connected();
            client.pause();

            await adapter.stop();

            expect((adapter as any).webSocketServer.clients.size).toBe(0);
        });
    });
});
