import { once } from 'node:events';
import { AxiSparkCore } from '@axisparkjs/core';
import { app } from '@axisparkjs/samples/browser-chat/src/app';
import { E2eTestFactory } from './support/e2e-test-factory';

// It uses the WebSocket client of Node.js, which has the same API as the browsers.
describe('Browser Chat App', () => {
    const url = `${E2eTestFactory.url.replace('http', 'ws')}/ws/chat`;
    let axiSparkCore: AxiSparkCore;
    let destroyed = false;

    const next = async (socket: WebSocket) => JSON.parse(((await once(socket, 'message'))[0] as MessageEvent).data);
    const join = async () => {
        const socket = new WebSocket(url);
        const welcome = await next(socket);
        return { socket, id: welcome.data.id as string };
    };

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({ app });
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    afterAll(async () => {
        if (!destroyed) await axiSparkCore.destroy();
    });

    it('should serve the browser client in the same server', async () => {
        const response = await fetch(E2eTestFactory.url);

        expect(response.status).toBe(200);
        expect(await response.text()).toContain('/ws/chat');
    });

    it('should acknowledge a message and broadcast it to the other connections', async () => {
        const ada = await join();
        const bob = await join();

        ada.socket.send(JSON.stringify({ event: 'chat:send', data: { text: 'Hello' }, id: 1 }));
        const [ack, message] = await Promise.all([next(ada.socket), next(bob.socket)]);

        expect(ack).toEqual({ event: 'ack', id: 1, data: { from: ada.id, text: 'Hello' } });
        expect(message).toEqual({ event: 'chat:message', data: { from: ada.id, text: 'Hello' } });
        ada.socket.close();
        bob.socket.close();
    });

    it('should acknowledge the errors', async () => {
        const { socket } = await join();

        socket.send(JSON.stringify({ event: 'chat:send', id: 'a' }));

        expect(await next(socket)).toEqual({ event: 'ack', id: 'a', data: expect.objectContaining({ error: 'The message is empty', status: 400 }) });
        socket.close();
    });

    it('should close the connection with a code and a reason', async () => {
        const { socket } = await join();

        socket.send(JSON.stringify({ event: 'chat:exit' }));

        expect((await once(socket, 'close'))[0]).toMatchObject({ code: 4000, reason: 'See you soon' });
    });

    it('should close the connections and the server when the application stops', async () => {
        const { socket } = await join();
        const closed = once(socket, 'close');

        await axiSparkCore.destroy();
        destroyed = true;

        expect((await closed)[0]).toMatchObject({ code: 1001 });
        await expect(fetch(E2eTestFactory.url)).rejects.toThrow();
    });
});
