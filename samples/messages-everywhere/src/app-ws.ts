import { AxiSparkFactory } from '@axisparkjs/core';
import { ConsoleTransport, LogLevel, SimpleFormatter } from '@axisparkjs/logger';
import { WebSocketPlugin } from '@axisparkjs/websocket';
import { WsWebSocketPluginOptionsFactory } from '@axisparkjs/websocket-ws';

export const app = AxiSparkFactory.create({
    name: 'Messages Everywhere App',
    basePath: __dirname,
    logTransports: [
        new ConsoleTransport({
            minLevel: LogLevel.Info,
            formatter: new SimpleFormatter()
        })
    ]
});

app.use(
    WebSocketPlugin,
    WsWebSocketPluginOptionsFactory.create({
        useHttpPluginServer: false,
        port: 3000,
        timeout: true,
        timeoutOptions: {
            time: 300
        }
    })
);
