import { once } from 'node:events';
import { AxiSparkCore } from '@axisparkjs/core';
import { app } from '@axisparkjs/samples/asyncapi-documents-websockets/src/app';
import { E2eTestFactory } from './support/e2e-test-factory';

describe('AsyncApi Documents WebSockets', () => {
    let axiSparkCore: AxiSparkCore;

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({ app });
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    afterAll(async () => {
        await axiSparkCore.destroy();
    });

    const document = async () => (await fetch(`${E2eTestFactory.url}/api/asyncapi.json`)).json();

    it('should serve the AsyncAPI document as JSON and YAML', async () => {
        const json = await document();
        expect(json).toMatchObject({ asyncapi: '3.0.0', info: { title: 'Chat', version: '1.0.0' }, defaultContentType: 'application/json' });

        const yaml = await fetch(`${E2eTestFactory.url}/api/asyncapi.yaml`);
        expect(yaml.headers.get('content-type')).toContain('text/yaml');
        expect(await yaml.text()).toContain('asyncapi: 3.0.0');
    });

    it('should describe the channel and its messages', async () => {
        const json = await document();

        expect(json.channels.chat).toEqual({
            address: '/chat',
            title: 'Chat',
            description: 'The chat room: every connection joins the lobby.',
            messages: {
                chat_send: { $ref: '#/components/messages/chat.chat_send' },
                'chat_send.reply': { $ref: '#/components/messages/chat.chat_send.reply' },
                chat_exit: { $ref: '#/components/messages/chat.chat_exit' },
                chat_welcome: { $ref: '#/components/messages/chat.chat_welcome' },
                chat_message: { $ref: '#/components/messages/chat.chat_message' }
            }
        });
        expect(json.operations['receive.chat.chat_send']).toEqual({
            action: 'receive',
            channel: { $ref: '#/channels/chat' },
            summary: 'Sends a message to the room',
            messages: [{ $ref: '#/channels/chat/messages/chat_send' }],
            reply: { channel: { $ref: '#/channels/chat' }, messages: [{ $ref: '#/channels/chat/messages/chat_send.reply' }] }
        });
        expect(json.operations['send.chat.chat_message'].action).toBe('send');
        expect(json.components.messages['chat.chat_send'].payload).toEqual({ $ref: '#/components/schemas/SendMessage' });
        expect(json.components.schemas.SendMessage).toEqual({
            type: 'object',
            description: 'A message to send to the room',
            properties: { text: { type: 'string', minLength: 1, maxLength: 500, description: 'The text of the message' } },
            required: ['text']
        });
        expect(json.servers).toEqual({ local: { host: 'localhost:3000', protocol: 'ws', pathname: '/ws' } });
    });

    it('should keep the documented messages working', async () => {
        const socket = new WebSocket(`${E2eTestFactory.url.replace('http', 'ws')}/ws/chat`);
        const next = async () => JSON.parse(((await once(socket, 'message'))[0] as MessageEvent).data);

        const welcome = await next();
        expect(welcome.event).toBe('chat:welcome');

        socket.send(JSON.stringify({ event: 'chat:send', data: { text: 'Hello' }, id: 1 }));
        expect(await next()).toEqual({ event: 'ack', id: 1, data: { from: welcome.data.id, text: 'Hello' } });
        socket.close();
    });
});
