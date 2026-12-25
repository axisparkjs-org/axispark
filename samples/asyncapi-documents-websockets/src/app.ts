import { AsyncApiPlugin, AsyncApiPluginOptionsFactory } from '@axisparkjs/asyncapi';
import { AxiSparkFactory } from '@axisparkjs/core';
import { HttpPlugin } from '@axisparkjs/http';
import { HttpPluginOptionsFactory } from '@axisparkjs/http-express';
import { ConsoleTransport, LogLevel, SimpleFormatter } from '@axisparkjs/logger';
import { WebSocketPlugin } from '@axisparkjs/websocket';
import { WsWebSocketPluginOptionsFactory } from '@axisparkjs/websocket-ws';

export const app = AxiSparkFactory.create({
    name: 'AsyncApi Documents WebSockets',
    basePath: __dirname,
    logTransports: [
        new ConsoleTransport({
            minLevel: LogLevel.Info,
            formatter: new SimpleFormatter()
        })
    ]
});

app.use(HttpPlugin, HttpPluginOptionsFactory.create({ port: 3000, basePath: '/api' }));
app.use(WebSocketPlugin, WsWebSocketPluginOptionsFactory.create({ path: '/ws', useHttpPluginServer: true }));

// Serves the document in http://localhost:3000/api/asyncapi.json and /api/asyncapi.yaml.
app.use(
    AsyncApiPlugin,
    AsyncApiPluginOptionsFactory.create({
        info: { title: 'Chat', version: '1.0.0', description: 'A chat over WebSockets' },
        servers: { local: { host: 'localhost:3000', protocol: 'ws', pathname: '/ws' } }
    })
);
