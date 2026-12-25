import { once } from 'node:events';
import { AxiSparkCore } from '@axisparkjs/core';
import { app } from '@axisparkjs/samples/messages-everywhere/src/app-ws';
import { WebSocketPlugin } from '@axisparkjs/websocket';
import { WsWebSocketAdapter } from '@axisparkjs/websocket-ws';
import { WebSocket } from 'ws';
import { E2eTestFactory } from './support/e2e-test-factory';

// The same classes as in messages-everywhere.e2e.spec.ts, with the ws adapter.
describe('Messages Everywhere App (ws)', () => {
    let axiSparkCore: AxiSparkCore;
    let socket: WebSocket;

    const next = async () => JSON.parse((await once(socket, 'message'))[0].toString());
    const connect = async (namespace = '') => {
        socket = new WebSocket(`${E2eTestFactory.url.replace('http', 'ws')}/websocket${namespace}`);
        // The namespaces with a connection event send a message when the connection is open.
        if (namespace === '/timeouts') await once(socket, 'open');
        else return await next();
    };
    const request = async (event: string, data?: unknown) => {
        socket.send(JSON.stringify({ event, data, id: 1 }));
        const { data: response, ...envelope } = await next();
        expect(envelope).toEqual({ event: 'ack', id: 1 });
        return response;
    };

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({ app });
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    afterEach(() => socket?.close());

    afterAll(async () => {
        await axiSparkCore.destroy();
    });

    it('should create the app with the ws adapter', () => {
        expect(axiSparkCore.used()).toEqual([{ type: WebSocketPlugin, options: expect.objectContaining({ adapter: WsWebSocketAdapter }) }]);
    });

    it('should run the connection event of each namespace', async () => {
        const data = { message: 'Connection event', connectionId: expect.any(String) };

        expect(await connect()).toEqual({ event: 'connection-event', data });
        socket.close();
        expect(await connect('/chat-v2')).toEqual({ event: 'connection-event-v2', data });
        expect(await request('message', 1)).toEqual({ message: 'Received message v2', data: 1 });
    });

    it('should acknowledge the messages with the same parameters as Socket.IO', async () => {
        const data = { text: 'Hello, WebSocket!' };
        await connect();

        expect(await request('message', data)).toEqual({ message: 'Received message', data });
        expect(await request('message-ack', data)).toEqual({ message: 'Received message ack', data });
        expect(await request('context', data)).toEqual({ context: true, message: true, connection: true, containsEq: true });
        expect(await request('user:created', data)).toEqual({ event: 'user:created', data });
    });

    it('should acknowledge the timeouts', async () => {
        await connect('/timeouts');

        expect(await request('fast')).toEqual({ done: true });
        expect(await request('slow')).toEqual({ error: 'Request timed out after 100ms', status: 408, description: "Event 'slow'" });
    });
});
