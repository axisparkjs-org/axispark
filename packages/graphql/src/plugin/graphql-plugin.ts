import { HttpServer } from '@axisparkjs/common';
import { AxiSparkContext, Plugin, PluginNotConfiguredError } from '@axisparkjs/core';
import { ClassRegistry, Injectable, Injector } from '@axisparkjs/di';
import {
    CacheGenerator,
    CacheProcessor,
    ExecutionTransport,
    ParameterGenerator,
    RateLimitGenerator,
    RateLimitProcessor,
    ResultProcessor,
    TimeoutGenerator,
    TimeoutProcessor
} from '@axisparkjs/engine';
import { HTTP_ADAPTER, HTTP_OPTIONS, HttpAdapter, HttpPlugin, HttpPluginOptions, HttpServerMount } from '@axisparkjs/http';
import { Logger } from '@axisparkjs/logger';
import { MemoryStore } from '@axisparkjs/store';
import { GraphQLSchema } from 'graphql';
import { GraphQLDefinitionGenerator, GraphQLFieldDefinition } from '../definitions';
import { GRAPHQL_DEFINITIONS, GRAPHQL_LOGGER, GRAPHQL_OPTIONS, GRAPHQL_SCHEMA } from '../di/tokens';
import {
    GraphQLArgsResolver,
    GraphQLCacheResolver,
    GraphQLContextResolver,
    GraphQLErrorMapper,
    GraphQLInfoResolver,
    GraphQLParentResolver,
    GraphQLRateLimitGuard,
    GraphQLRateLimitResolver,
    GraphQLRequestResolver,
    GraphQLResultResolver,
    GraphQLTimeoutResolver
} from '../implementations';
import { GraphQLSchemaBuilder, GraphQLSchemaLoader } from '../schema';
import { GraphiQLPage, GraphQLClientAddress, GraphQLHttpServer, GraphQLOperationFactory, GraphQLSubscriptionServer, GraphQLValidationRules } from '../server';
import { GraphQLParameter } from '../types';
import { GraphQLPluginOptions } from './graphql-plugin-options';

const DEFAULT_PATH = '/graphql';
const DEFAULT_PORT = 4000;
const DEFAULT_TIMEOUT = 5_000;

/**
 * A plugin for serving a GraphQL API whose fields are resolved by the classes decorated with `@GraphQLResolver()`. The schema (SDL) is the
 * contract. Queries and mutations are served over HTTP with `graphql-http`, and subscriptions over WebSocket with `graphql-ws`, on the
 * server of the `HttpPlugin` or on their own port. Every decorated field runs through the execution engine.
 */
@Injectable()
export class GraphQLPlugin extends Plugin {
    static override readonly dependencies = [{ plugin: HttpPlugin, optional: true }];

    private context: AxiSparkContext;
    declare protected options: GraphQLPluginOptions;
    private schema: GraphQLSchema;
    private httpServer: GraphQLHttpServer;
    private subscriptionServer?: GraphQLSubscriptionServer;
    private httpPlugin?: { options: HttpPluginOptions; adapter: HttpAdapter };

    constructor(
        private logger: Logger,
        private readonly injector: Injector
    ) {
        super();
    }

    async onRegister(context: AxiSparkContext, options?: GraphQLPluginOptions): Promise<void> {
        if (!options) throw new PluginNotConfiguredError(GraphQLPlugin.name);
        this.context = context;
        this.options = options;
        this.logger = this.logger.child('GraphQLPlugin');

        if (this.options.useHttpPluginServer) {
            this.httpPlugin = await this.resolveHttpPlugin();
            // The requests share the server of the HTTP plugin, so they are behind the same proxies.
            if (this.options.trustProxy === undefined && this.httpPlugin.options.trustProxy !== undefined) {
                this.options = { ...this.options, trustProxy: this.httpPlugin.options.trustProxy };
            }
        }

        this.context.container.bind({ token: GRAPHQL_OPTIONS, useValue: this.options });
        this.context.container.bind({ token: GRAPHQL_LOGGER, useValue: this.logger });
        GraphQLErrorMapper.configure({ maskErrors: this.options.maskErrors });
        await this.registerImplementations();

        const loader = await this.injector.get(GraphQLSchemaLoader);
        const schema = loader.load(this.options.schema, this.context.config.basePath ?? process.cwd());
        const definitions = await this.generateDefinitions(schema);
        const builder = await this.injector.get(GraphQLSchemaBuilder);
        this.schema = builder.build(schema, definitions);
        this.context.container.bind({ token: GRAPHQL_SCHEMA, useValue: this.schema });
        this.context.container.bind({ token: GRAPHQL_DEFINITIONS, useValue: definitions });

        await this.createServers();
        await this.logger.info(`Plugin registered`);
    }

    private async resolveHttpPlugin(): Promise<{ options: HttpPluginOptions; adapter: HttpAdapter }> {
        try {
            return { options: await this.injector.get<HttpPluginOptions>(HTTP_OPTIONS), adapter: await this.injector.get<HttpAdapter>(HTTP_ADAPTER) };
        } catch (error) {
            throw new Error(
                `GraphQLPlugin is configured with useHttpPluginServer, but the HttpPlugin is not registered. Register the HttpPlugin before the GraphQLPlugin.`,
                { cause: error }
            );
        }
    }

    private async registerImplementations(): Promise<void> {
        ResultProcessor.registerResult(ExecutionTransport.GraphQL, await this.injector.get(GraphQLResultResolver));
        if (this.options.timeout) TimeoutGenerator.registerTimeout(ExecutionTransport.GraphQL, this.options.timeoutOptions?.time ?? DEFAULT_TIMEOUT);
        // The resolver is always registered, so the `@Timeout()` of a field works without a default timeout.
        TimeoutProcessor.registerTimeout(ExecutionTransport.GraphQL, await this.injector.get(GraphQLTimeoutResolver));
        await this.registerRateLimits();
        CacheGenerator.registerCache(ExecutionTransport.GraphQL, { ttl: this.options.cacheOptions?.ttl });
        CacheProcessor.registerCache(ExecutionTransport.GraphQL, await this.injector.get(GraphQLCacheResolver));

        ParameterGenerator.registerParameter(GraphQLParameter.Args, await this.injector.get(GraphQLArgsResolver));
        ParameterGenerator.registerParameter(GraphQLParameter.Parent, await this.injector.get(GraphQLParentResolver));
        ParameterGenerator.registerParameter(GraphQLParameter.Info, await this.injector.get(GraphQLInfoResolver));
        ParameterGenerator.registerParameter(GraphQLParameter.Request, await this.injector.get(GraphQLRequestResolver));
        ParameterGenerator.registerParameter(GraphQLParameter.Context, await this.injector.get(GraphQLContextResolver));
    }

    private async registerRateLimits(): Promise<void> {
        if (!this.options.rateLimit) {
            RateLimitGenerator.registerRateLimit(ExecutionTransport.GraphQL);
            RateLimitProcessor.registerRateLimit(ExecutionTransport.GraphQL);
            // The guard is removed, as the HTTP and WebSocket plugins do with their disabled components.
            ClassRegistry.remove(GraphQLRateLimitGuard);
            this.context.container.unbind(GraphQLRateLimitGuard);
            return;
        }

        RateLimitGenerator.registerRateLimit(ExecutionTransport.GraphQL, {
            ttl: this.options.rateLimitOptions?.ttl,
            limit: this.options.rateLimitOptions?.limit
        });
        RateLimitProcessor.registerRateLimit(ExecutionTransport.GraphQL, await this.injector.get(GraphQLRateLimitResolver));
    }

    private async generateDefinitions(schema: GraphQLSchema): Promise<GraphQLFieldDefinition[]> {
        const generator = await this.injector.get(GraphQLDefinitionGenerator);
        const definitions = await generator.generate(schema);
        for (const definition of definitions) {
            await this.logger.debug(
                `Registered GraphQL field ${definition.parentType}.${definition.fieldName} for ${definition.target.name}.${String(definition.propertyKey)}`
            );
        }
        await this.logger.info(`Registered ${definitions.length} GraphQL fields`);
        return definitions;
    }

    private async createServers(): Promise<void> {
        const basePath = this.httpPlugin ? (this.httpPlugin.options.basePath ?? '') : '';
        const path = HttpServerMount.normalizePath(`${basePath}/${this.options.path ?? DEFAULT_PATH}`);
        const subscriptions = this.options.subscriptions;
        const subscriptionPath =
            this.schema.getSubscriptionType() && subscriptions !== false
                ? HttpServerMount.normalizePath(subscriptions?.path ? `${basePath}/${subscriptions.path}` : path)
                : undefined;

        const common = {
            schema: this.schema,
            rules: new GraphQLValidationRules(this.options),
            address: new GraphQLClientAddress(this.options.trustProxy),
            operations: await this.injector.get(GraphQLOperationFactory)
        };
        this.httpServer = new GraphQLHttpServer({ ...common, path, graphiql: this.options.graphiql ? new GraphiQLPage(path, subscriptionPath) : undefined });
        if (subscriptionPath) {
            this.subscriptionServer = new GraphQLSubscriptionServer({
                ...common,
                path: subscriptionPath,
                connectionInitWaitTimeout: subscriptions ? subscriptions.connectionInitWaitTimeout : undefined
            });
        }
    }

    /** Creates the stores when the plugin starts, so a shared store can use the connections registered by other plugins. */
    private async registerStores(): Promise<void> {
        if (this.options.rateLimit) {
            const provider = this.options.rateLimitOptions?.store ?? MemoryStore();
            RateLimitProcessor.registerRateLimitStore(ExecutionTransport.GraphQL, await provider('rate-limit', this.context));
        }
        const provider = this.options.cacheOptions?.store ?? MemoryStore();
        CacheProcessor.registerCacheStore(ExecutionTransport.GraphQL, await provider('cache', this.context));
    }

    async onStart(): Promise<void> {
        await this.registerStores();

        let server: HttpServer;
        let port: number | undefined;
        if (this.httpPlugin) {
            server = this.httpPlugin.adapter.getHttpServer();
            port = this.httpPlugin.options.port;
            this.httpServer.mountOn(server);
        } else {
            port = this.options.port ?? DEFAULT_PORT;
            server = await this.httpServer.listen(port);
        }
        this.subscriptionServer?.attach(server);

        const subscriptions = this.subscriptionServer ? ` and subscriptions at ${this.subscriptionServer.path}` : '';
        await this.logger.info(`Plugin started. GraphQL endpoint at ${this.httpServer.path}${subscriptions} on port ${port}`);
    }

    async onStop(): Promise<void> {
        await this.subscriptionServer?.close();
        await this.httpServer?.close();
        await this.logger.info(`Plugin stopped`);
    }
}
