import { ClassRegistry } from '@axisparkjs/di';
import {
    CacheGenerator,
    CacheProcessor,
    ExecutionTransport,
    RateLimitGenerator,
    RateLimitProcessor,
    TimeoutGenerator,
    TimeoutProcessor
} from '@axisparkjs/engine';
import { HTTP_ADAPTER, HTTP_OPTIONS } from '@axisparkjs/http';
import { InMemoryRateLimitStore } from '@axisparkjs/store';
import { createServer } from 'node:http';
import { createSchema } from '../../test/schema';
import { GraphQLDefinitionGenerator } from '../definitions';
import { GRAPHQL_DEFINITIONS, GRAPHQL_LOGGER, GRAPHQL_OPTIONS, GRAPHQL_SCHEMA } from '../di/tokens';
import { GraphQLErrorMapper, GraphQLRateLimitGuard } from '../implementations';
import { GraphQLSchemaBuilder, GraphQLSchemaLoader } from '../schema';
import { GraphQLHttpServer, GraphQLOperationFactory, GraphQLSubscriptionServer } from '../server';
import { GraphQLPlugin } from './graphql-plugin';
import { GraphQLPluginOptions } from './graphql-plugin-options';
import { GraphQLPluginOptionsFactory } from './graphql-plugin-options-factory';

describe('GraphQLPluginOptionsFactory', () => {
    it('creates the options with their defaults', () => {
        expect(GraphQLPluginOptionsFactory.create({ schema: 'schema.graphql', graphiql: true })).toEqual({
            plugin: GraphQLPlugin,
            schema: 'schema.graphql',
            path: '/graphql',
            useHttpPluginServer: false,
            port: 4000,
            graphiql: true,
            introspection: true,
            maskErrors: true,
            timeout: false,
            timeoutOptions: { time: 5000 },
            rateLimit: false
        });
        expect(GraphQLPluginOptionsFactory.create().schema).toEqual([]);
    });
});

describe('GraphQLPlugin', () => {
    const createPlugin = ({ config = { basePath: '/app' }, http }: { config?: object; http?: { options: object; server: unknown } | 'missing' } = {}) => {
        const schema = createSchema();
        const loader = { load: jest.fn().mockReturnValue(schema) };
        const definitions = [{ target: class Handler {}, propertyKey: 'user', parentType: 'Query', fieldName: 'user' }];
        const generator = { generate: jest.fn().mockResolvedValue(definitions) };
        const injector = {
            get: jest.fn(async (token: unknown) => {
                if (token === GraphQLSchemaLoader) return loader;
                if (token === GraphQLDefinitionGenerator) return generator;
                if (token === GraphQLSchemaBuilder) return new GraphQLSchemaBuilder();
                if (token === GraphQLOperationFactory) return { create: jest.fn() };
                if (token === HTTP_OPTIONS || token === HTTP_ADAPTER) {
                    if (!http || http === 'missing') throw new Error('Not bound');
                    return token === HTTP_OPTIONS ? http.options : { getHttpServer: () => http.server };
                }
                return {};
            })
        };
        const container = { bind: jest.fn(), unbind: jest.fn() };
        const logger = { child: jest.fn().mockReturnThis(), info: jest.fn(), debug: jest.fn() };
        const plugin = new GraphQLPlugin(logger as any, injector as any);
        const context: any = { container, config };
        return { plugin, loader, schema, container, logger, context, definitions };
    };
    const options = (values: Partial<GraphQLPluginOptions> = {}) => GraphQLPluginOptionsFactory.create({ schema: 'schema.graphql', ...values });
    const optionsOf = (container: { bind: jest.Mock }) => container.bind.mock.calls.find(([binding]) => binding.token === GRAPHQL_OPTIONS)?.[0].useValue;

    afterEach(() => {
        jest.restoreAllMocks();
        GraphQLErrorMapper.configure({});
    });

    it('requires options', async () => {
        await expect(createPlugin().plugin.onRegister({} as any)).rejects.toThrow();
    });

    it('registers the bindings and the schema, and serves on its own port', async () => {
        const configure = jest.spyOn(GraphQLErrorMapper, 'configure');
        const listen = jest.spyOn(GraphQLHttpServer.prototype, 'listen').mockResolvedValue(createServer());
        const attach = jest.spyOn(GraphQLSubscriptionServer.prototype, 'attach').mockReturnValue();
        const closeHttp = jest.spyOn(GraphQLHttpServer.prototype, 'close').mockResolvedValue();
        const closeSubscriptions = jest.spyOn(GraphQLSubscriptionServer.prototype, 'close').mockResolvedValue();
        const test = createPlugin();
        await test.plugin.onRegister(test.context, options({ maskErrors: false, port: 4100 }));

        expect(configure).toHaveBeenCalledWith({ maskErrors: false });
        expect(test.loader.load).toHaveBeenCalledWith('schema.graphql', '/app');
        for (const token of [GRAPHQL_OPTIONS, GRAPHQL_LOGGER, GRAPHQL_SCHEMA, GRAPHQL_DEFINITIONS]) {
            expect(test.container.bind).toHaveBeenCalledWith(expect.objectContaining({ token }));
        }
        expect(test.logger.debug).toHaveBeenCalledWith('Registered GraphQL field Query.user for Handler.user');
        expect(optionsOf(test.container).trustProxy).toBeUndefined();

        await test.plugin.onStart();
        expect(listen).toHaveBeenCalledWith(4100);
        expect(attach).toHaveBeenCalled();
        expect(test.logger.info).toHaveBeenCalledWith('Plugin started. GraphQL endpoint at /graphql and subscriptions at /graphql on port 4100');

        await test.plugin.onStop();
        expect(closeHttp).toHaveBeenCalled();
        expect(closeSubscriptions).toHaveBeenCalled();
    });

    it('uses the defaults without the options factory, and without subscriptions', async () => {
        const listen = jest.spyOn(GraphQLHttpServer.prototype, 'listen').mockResolvedValue(createServer());
        const attach = jest.spyOn(GraphQLSubscriptionServer.prototype, 'attach');
        const test = createPlugin({ config: {} });
        await test.plugin.onRegister(test.context, { plugin: GraphQLPlugin, schema: 'schema.graphql', subscriptions: false });

        expect(test.loader.load).toHaveBeenCalledWith('schema.graphql', process.cwd());
        await test.plugin.onStart();
        expect(listen).toHaveBeenCalledWith(4000);
        expect(attach).not.toHaveBeenCalled();
        expect(test.logger.info).toHaveBeenCalledWith('Plugin started. GraphQL endpoint at /graphql on port 4000');
    });

    it('mounts the endpoints on the server of the HTTP plugin, with its base path and trustProxy', async () => {
        const server = createServer();
        const mountOn = jest.spyOn(GraphQLHttpServer.prototype, 'mountOn').mockReturnValue();
        const attach = jest.spyOn(GraphQLSubscriptionServer.prototype, 'attach').mockReturnValue();
        const test = createPlugin({ http: { options: { basePath: '/api', port: 3000, trustProxy: 'loopback' }, server } });
        await test.plugin.onRegister(test.context, options({ useHttpPluginServer: true, path: 'gql', graphiql: true, subscriptions: { path: '/ws/graphql' } }));

        expect(optionsOf(test.container).trustProxy).toBe('loopback');
        await test.plugin.onStart();
        expect(mountOn).toHaveBeenCalledWith(server);
        expect(attach).toHaveBeenCalledWith(server);
        expect(test.logger.info).toHaveBeenCalledWith('Plugin started. GraphQL endpoint at /api/gql and subscriptions at /api/ws/graphql on port 3000');
    });

    it('keeps its own trustProxy, and accepts an HTTP plugin without base path or trustProxy', async () => {
        const own = createPlugin({ http: { options: { trustProxy: true }, server: createServer() } });
        await own.plugin.onRegister(own.context, options({ useHttpPluginServer: true, trustProxy: false }));
        expect(optionsOf(own.container).trustProxy).toBe(false);

        jest.spyOn(GraphQLHttpServer.prototype, 'mountOn').mockReturnValue();
        jest.spyOn(GraphQLSubscriptionServer.prototype, 'attach').mockReturnValue();
        const bare = createPlugin({ http: { options: {}, server: createServer() } });
        await bare.plugin.onRegister(bare.context, options({ useHttpPluginServer: true, path: undefined }));
        expect(optionsOf(bare.container).trustProxy).toBeUndefined();
        await bare.plugin.onStart();
        expect(bare.logger.info).toHaveBeenCalledWith('Plugin started. GraphQL endpoint at /graphql and subscriptions at /graphql on port undefined');
    });

    it('fails when useHttpPluginServer is set without the HTTP plugin', async () => {
        const test = createPlugin({ http: 'missing' });
        await expect(test.plugin.onRegister(test.context, options({ useHttpPluginServer: true }))).rejects.toThrow(
            'GraphQLPlugin is configured with useHttpPluginServer, but the HttpPlugin is not registered. Register the HttpPlugin before the GraphQLPlugin.'
        );
    });

    it('stops without being registered', async () => {
        await expect(createPlugin().plugin.onStop()).resolves.toBeUndefined();
    });

    it('registers the timeouts: the resolver always, and the default timeout only when timeout is enabled', async () => {
        const generator = jest.spyOn(TimeoutGenerator, 'registerTimeout');
        const processor = jest.spyOn(TimeoutProcessor, 'registerTimeout');
        const test = createPlugin();
        await test.plugin.onRegister(test.context, options());
        expect(generator).not.toHaveBeenCalled();
        expect(processor).toHaveBeenCalledWith(ExecutionTransport.GraphQL, expect.anything());

        await test.plugin.onRegister(test.context, options({ timeout: true, timeoutOptions: { time: 250 } }));
        expect(generator).toHaveBeenLastCalledWith(ExecutionTransport.GraphQL, 250);
        await test.plugin.onRegister(test.context, options({ timeout: true, timeoutOptions: undefined }));
        expect(generator).toHaveBeenLastCalledWith(ExecutionTransport.GraphQL, 5000);
    });

    it('removes the rate limits and the guard when rateLimit is disabled, and registers the cache', async () => {
        jest.spyOn(GraphQLHttpServer.prototype, 'listen').mockResolvedValue(createServer());
        jest.spyOn(GraphQLSubscriptionServer.prototype, 'attach').mockReturnValue();
        const generator = jest.spyOn(RateLimitGenerator, 'registerRateLimit');
        const store = jest.spyOn(RateLimitProcessor, 'registerRateLimitStore');
        const cache = jest.spyOn(CacheGenerator, 'registerCache');
        const cacheStore = jest.spyOn(CacheProcessor, 'registerCacheStore');
        const remove = jest.spyOn(ClassRegistry, 'remove');
        const test = createPlugin();
        await test.plugin.onRegister(test.context, options({ cacheOptions: { ttl: 100 } }));
        await test.plugin.onStart();

        expect(generator).toHaveBeenCalledWith(ExecutionTransport.GraphQL);
        expect(remove).toHaveBeenCalledWith(GraphQLRateLimitGuard);
        expect(test.container.unbind).toHaveBeenCalledWith(GraphQLRateLimitGuard);
        expect(store).not.toHaveBeenCalled();
        expect(cache).toHaveBeenCalledWith(ExecutionTransport.GraphQL, { ttl: 100 });
        expect(cacheStore).toHaveBeenCalledWith(ExecutionTransport.GraphQL, expect.anything());
    });

    it('registers the rate limits and their stores when rateLimit is enabled', async () => {
        jest.spyOn(GraphQLHttpServer.prototype, 'listen').mockResolvedValue(createServer());
        jest.spyOn(GraphQLSubscriptionServer.prototype, 'attach').mockReturnValue();
        const generator = jest.spyOn(RateLimitGenerator, 'registerRateLimit');
        const store = jest.spyOn(RateLimitProcessor, 'registerRateLimitStore');
        const cacheStore = jest.spyOn(CacheProcessor, 'registerCacheStore');
        const custom = new InMemoryRateLimitStore();
        const provider = jest.fn().mockResolvedValue(custom);
        const cacheProvider = jest.fn().mockResolvedValue('cache');
        const test = createPlugin();
        await test.plugin.onRegister(
            test.context,
            options({ rateLimit: true, rateLimitOptions: { ttl: 1000, limit: 5, store: provider }, cacheOptions: { store: cacheProvider } })
        );
        await test.plugin.onStart();

        expect(generator).toHaveBeenCalledWith(ExecutionTransport.GraphQL, { ttl: 1000, limit: 5 });
        expect(provider).toHaveBeenCalledWith('rate-limit', test.context);
        expect(store).toHaveBeenCalledWith(ExecutionTransport.GraphQL, custom);
        expect(cacheStore).toHaveBeenCalledWith(ExecutionTransport.GraphQL, 'cache');

        const defaults = createPlugin();
        await defaults.plugin.onRegister(defaults.context, options({ rateLimit: true }));
        await defaults.plugin.onStart();
        expect(generator).toHaveBeenLastCalledWith(ExecutionTransport.GraphQL, { ttl: undefined, limit: undefined });
        expect(store).toHaveBeenLastCalledWith(ExecutionTransport.GraphQL, expect.any(InMemoryRateLimitStore));
    });
});
