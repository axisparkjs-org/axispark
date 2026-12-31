import { WebSocketPlugin } from '@axisparkjs/websocket';
import { WsWebSocketAdapter } from '../adapter/ws-websocket-adapter';
import { WsWebSocketPluginOptionsFactory } from './ws-websocket-plugin-options-factory';

describe('WsWebSocketPluginOptionsFactory', () => {
    it('creates the default options', () => {
        expect(WsWebSocketPluginOptionsFactory.create()).toEqual({
            plugin: WebSocketPlugin,
            adapter: WsWebSocketAdapter,
            path: '/websocket',
            useHttpPluginServer: false,
            port: 3000,
            maxPayload: 1024 * 1024,
            heartbeatInterval: 30_000,
            perMessageDeflate: false,
            timeout: false,
            timeoutOptions: { time: 5000 },
            rateLimit: false
        });
    });

    it('applies the overrides and keeps the default time of the timeout options', () => {
        const options = WsWebSocketPluginOptionsFactory.create({ path: '/ws', heartbeatInterval: 0, timeoutOptions: { message: 'Too slow' } });

        expect(options).toMatchObject({ path: '/ws', heartbeatInterval: 0, timeoutOptions: { time: 5000, message: 'Too slow' } });
    });
});
