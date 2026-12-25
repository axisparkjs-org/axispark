import { AxiSparkFactory } from '@axisparkjs/core';
import { HttpPlugin } from '@axisparkjs/http';
import { HttpPluginOptionsFactory } from '@axisparkjs/http-fastify';
import { ConsoleTransport, LogLevel, SimpleFormatter } from '@axisparkjs/logger';
import { WebSocketPlugin } from '@axisparkjs/websocket';
import { WsWebSocketPluginOptionsFactory } from '@axisparkjs/websocket-ws';

export const app = AxiSparkFactory.create({
    name: 'Browser Chat App',
    basePath: __dirname,
    logTransports: [
        new ConsoleTransport({
            minLevel: LogLevel.Info,
            formatter: new SimpleFormatter()
        })
    ]
});

// Serves the client in public/index.html: open http://localhost:3000 in several tabs.
app.use(HttpPlugin, HttpPluginOptionsFactory.create({ port: 3000, staticFiles: true }));

app.use(
    WebSocketPlugin,
    WsWebSocketPluginOptionsFactory.create({
        path: '/ws',
        useHttpPluginServer: true,
        heartbeatInterval: 30_000
    })
);
