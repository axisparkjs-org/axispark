import { Factory } from '@axisparkjs/common';
import { WebSocketPlugin } from '@axisparkjs/websocket';
import { WsWebSocketAdapter } from '../adapter/ws-websocket-adapter';
import { WsWebSocketPluginOptions } from './ws-websocket-plugin-options';

/**
 * A factory of the options of the WebSocket plugin with the `ws` adapter, which completes the given options with the default values.
 */
export class WsWebSocketPluginOptionsFactoryStatic implements Factory<WsWebSocketPluginOptions> {
    /**
     * Creates the options of the plugin.
     * @param options The options that override the default values.
     * @returns The options of the plugin.
     */
    create(options?: Partial<Omit<WsWebSocketPluginOptions, 'plugin' | 'adapter'>>): WsWebSocketPluginOptions {
        return {
            plugin: WebSocketPlugin,
            adapter: WsWebSocketAdapter,
            path: '/websocket',
            useHttpPluginServer: false,
            port: 3000,
            maxPayload: WsWebSocketAdapter.DEFAULT_MAX_PAYLOAD,
            heartbeatInterval: WsWebSocketAdapter.DEFAULT_HEARTBEAT_INTERVAL,
            perMessageDeflate: false,
            timeout: false,
            rateLimit: false,
            ...options,
            timeoutOptions: {
                time: 5000,
                ...options?.timeoutOptions
            }
        };
    }
}

/**
 * The factory of the options of the WebSocket plugin with the `ws` adapter.
 */
export const WsWebSocketPluginOptionsFactory = new WsWebSocketPluginOptionsFactoryStatic();
