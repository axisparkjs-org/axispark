import { OpenApiProperty, OpenApiSchema } from '@axisparkjs/openapi';
import { WebSocket, WebSocketEvent, WsConnection, WsData } from '@axisparkjs/websocket';
import { AsyncApiChannel } from '../decorators/asyncapi-channel';
import { AsyncApiMessage } from '../decorators/asyncapi-message';
import { AsyncApiSend } from '../decorators/asyncapi-send';
import { AsyncApiDocumentGenerator } from './asyncapi-document-generator';

@OpenApiSchema()
class Ping {
    @OpenApiProperty({ type: 'number' })
    at: number;
}

@WebSocket()
@AsyncApiSend('ping', { payload: Ping })
@AsyncApiSend('ping', { summary: 'Sent twice' })
class RootSocket {
    @WebSocketEvent('connection')
    onConnection() {}

    @WebSocketEvent('ping')
    @AsyncApiMessage({ payload: Ping, reply: 'string', title: 'Ping', description: 'Checks the connection', deprecated: true })
    onPing() {}

    @WebSocketEvent(/^room:.+$/)
    onRoom(@WsConnection() _connection: unknown, @WsData() _data: Ping) {}

    @WebSocketEvent('typed')
    onTyped(@WsData() _data: string) {}

    @WebSocketEvent('untyped')
    onUntyped(@WsConnection() _connection: unknown) {}

    @WebSocketEvent('...')
    onDots() {}

    @WebSocketEvent('!!!')
    onSymbols() {}
}

@WebSocket('news')
@AsyncApiChannel({ title: 'News', summary: 'The news', description: 'All the news' })
class NewsSocket {}

@WebSocket('news')
class MoreNewsSocket {
    @WebSocketEvent('read')
    @AsyncApiMessage({ summary: 'Reads the news' })
    onRead() {}
}

@WebSocket('/plain')
class PlainSocket {}

describe('AsyncApiDocumentGenerator', () => {
    const options = { info: { title: 'Chat', version: '1.0.0' } } as any;

    it('should generate the channels, operations and messages', () => {
        const document = new AsyncApiDocumentGenerator(options).generate([RootSocket, NewsSocket, MoreNewsSocket, PlainSocket]).toObject() as any;

        expect(document).toMatchObject({ asyncapi: '3.0.0', info: options.info, defaultContentType: 'application/json' });
        expect(document.servers).toBeUndefined();
        expect(Object.keys(document.channels)).toEqual(['root', 'news', 'plain']);
        expect(document.channels.news).toEqual({
            address: '/news',
            title: 'News',
            summary: 'The news',
            description: 'All the news',
            messages: { read: { $ref: '#/components/messages/news.read' } }
        });
        expect(document.channels.plain).toEqual({ address: '/plain', messages: {} });
        expect(Object.keys(document.channels.root.messages)).toEqual(['ping', 'ping.reply', 'room_.', 'typed', 'untyped', '...', 'message', 'ping.send']);

        expect(document.operations['receive.root.ping']).toEqual({
            action: 'receive',
            channel: { $ref: '#/channels/root' },
            messages: [{ $ref: '#/channels/root/messages/ping' }],
            reply: { channel: { $ref: '#/channels/root' }, messages: [{ $ref: '#/channels/root/messages/ping.reply' }] }
        });
        expect(document.operations['send.root.ping.send']).toEqual({
            action: 'send',
            channel: { $ref: '#/channels/root' },
            summary: 'Sent twice',
            messages: [{ $ref: '#/channels/root/messages/ping.send' }]
        });
        expect(document.operations['receive.root.connection']).toBeUndefined();
        expect(document.components.messages['root.ping.send']).toEqual({ name: 'ping', summary: 'Sent twice', payload: { $ref: '#/components/schemas/Ping' } });

        const messages = document.components.messages;
        expect(messages['root.ping']).toEqual({
            name: 'ping',
            title: 'Ping',
            description: 'Checks the connection',
            deprecated: true,
            payload: { $ref: '#/components/schemas/Ping' }
        });
        expect(messages['root.ping.reply']).toEqual({ name: 'ping reply', summary: 'The acknowledgement of the message.', payload: { type: 'string' } });
        expect(messages['root.room_.']).toEqual({
            name: '/^room:.+$/',
            description: 'Any event that matches /^room:.+$/.',
            payload: { $ref: '#/components/schemas/Ping' }
        });
        expect(messages['root.typed'].payload).toEqual({ type: 'string' });
        expect(messages['root.untyped']).toEqual({ name: 'untyped' });
        expect(messages['root.message']).toEqual({ name: '!!!' });
        expect(document.components.schemas).toEqual({ Ping: { type: 'object', properties: { at: { type: 'number' } } } });
    });

    it('should use the servers and the content type of the options, and omit the empty components', () => {
        const servers = { local: { host: 'localhost:3000', protocol: 'ws' } };

        const document = new AsyncApiDocumentGenerator({ ...options, servers, defaultContentType: 'text/plain' }).generate([PlainSocket]).toObject();

        expect(document).toEqual({
            asyncapi: '3.0.0',
            info: options.info,
            defaultContentType: 'text/plain',
            servers,
            channels: { plain: { address: '/plain', messages: {} } },
            operations: {},
            components: {}
        });
    });

    it('should read the registered WebSocket classes by default', () => {
        const document = new AsyncApiDocumentGenerator(options).generate().toObject() as any;

        expect(document.channels.root).toBeDefined();
    });
});
