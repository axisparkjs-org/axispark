import { AxiSparkFactory } from '@axisparkjs/core';
import { GraphQLPlugin, GraphQLPluginOptionsFactory } from '@axisparkjs/graphql';
import { HttpPlugin } from '@axisparkjs/http';
import { HttpPluginOptionsFactory } from '@axisparkjs/http-express';
import { ConsoleTransport, LogLevel, SimpleFormatter } from '@axisparkjs/logger';
import { McpPlugin, McpPluginOptionsFactory } from '@axisparkjs/mcp';
import { WebSocketPlugin } from '@axisparkjs/websocket';
import { WsWebSocketPluginOptionsFactory } from '@axisparkjs/websocket-ws';

export const app = AxiSparkFactory.create({
    name: 'GraphQL API',
    basePath: __dirname,
    // The app files create applications when they are imported, so the scanner does not load them. The bootstrap files are excluded by default.
    scanner: { exclude: ['**/app-*.{js,ts}'] },
    logTransports: [
        new ConsoleTransport({
            minLevel: LogLevel.Info,
            formatter: new SimpleFormatter()
        })
    ]
});

app.use(HttpPlugin, HttpPluginOptionsFactory.create({ basePath: '/api', port: 3000 }));
// The WebSocket gateway, the MCP server and the GraphQL endpoint share the server of the HTTP plugin, on different paths.
app.use(WebSocketPlugin, WsWebSocketPluginOptionsFactory.create({ useHttpPluginServer: true, path: '/ws' }));
app.use(McpPlugin, McpPluginOptionsFactory.create({ transport: 'http', path: '/mcp', useHttpPluginServer: true }));
app.use(
    GraphQLPlugin,
    GraphQLPluginOptionsFactory.create({
        schema: 'schema/*.graphql',
        useHttpPluginServer: true,
        graphiql: true,
        maxDepth: 5,
        rateLimit: true
    })
);
