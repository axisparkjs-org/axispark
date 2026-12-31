import { AxiSparkFactory } from '@axisparkjs/core';
import { GraphQLPlugin, GraphQLPluginOptionsFactory } from '@axisparkjs/graphql';
import { ConsoleTransport, LogLevel, SimpleFormatter } from '@axisparkjs/logger';

export const app = AxiSparkFactory.create({
    name: 'GraphQL API',
    basePath: __dirname,
    // The app files create applications when they are imported, so the scanner does not load them. The bootstrap files are excluded by default.
    scanner: { exclude: ['**/app-*.{js,ts}', '**/controller.ts', '**/sockets.ts', '**/users-mcp.ts'] },
    logTransports: [
        new ConsoleTransport({
            minLevel: LogLevel.Info,
            formatter: new SimpleFormatter()
        })
    ]
});

// Without the HTTP plugin, the GraphQL plugin opens its own server, on port 4000 by default.
app.use(GraphQLPlugin, GraphQLPluginOptionsFactory.create({ schema: 'schema/*.graphql', introspection: false, rateLimit: true }));
