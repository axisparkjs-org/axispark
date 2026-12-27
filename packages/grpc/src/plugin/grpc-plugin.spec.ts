import { HealthEngine } from '@axisparkjs/core';
import { ClassRegistry } from '@axisparkjs/di';
import { CacheProcessor, ExecutionTransport, RateLimitGenerator, RateLimitProcessor, TimeoutGenerator, TimeoutProcessor } from '@axisparkjs/engine';
import { InMemoryRateLimitStore } from '@axisparkjs/store';
import { GrpcDefinitionGenerator, GrpcProtoLoader } from '../definitions';
import { GRPC_DEFINITIONS, GRPC_OPTIONS, GRPC_SERVER } from '../di/tokens';
import { GrpcErrorMapper, GrpcRateLimitGuard } from '../implementations';
import { GrpcReflectionLoader, GrpcServer } from '../server';
import { GrpcPlugin } from './grpc-plugin';
import { GrpcPluginOptionsFactory } from './grpc-plugin-options-factory';

describe('GrpcPluginOptionsFactory', () => {
    it('creates the options with their defaults', () => {
        expect(GrpcPluginOptionsFactory.create({ protos: [{ file: 'a.proto' }], health: false })).toEqual({
            plugin: GrpcPlugin,
            protos: [{ file: 'a.proto' }],
            url: '0.0.0.0:50051',
            credentials: { type: 'insecure' },
            shutdownTimeout: 5000,
            maskErrors: true,
            health: false,
            reflection: false,
            timeout: false,
            timeoutOptions: { time: 5000 },
            rateLimit: false
        });
        expect(GrpcPluginOptionsFactory.create().protos).toEqual([]);
    });
});

describe('GrpcPlugin', () => {
    const definitions = {
        packageDefinition: {},
        methods: [{ service: 'a.Service', path: '/a.Service/Get', target: class Handler {}, propertyKey: 'get' }]
    };
    const createPlugin = (config: object = { basePath: '/app' }) => {
        const instance = { addService: jest.fn() };
        const server = {
            create: jest.fn().mockReturnValue(instance),
            createCredentials: jest.fn().mockReturnValue('creds'),
            bind: jest.fn().mockResolvedValue(1234),
            shutdown: jest.fn()
        };
        const loader = { load: jest.fn().mockReturnValue({}) };
        const generator = { generate: jest.fn().mockResolvedValue(definitions) };
        const reflection = { addToServer: jest.fn() };
        const injector = {
            get: jest.fn(async (token: unknown) => {
                if (token === GrpcServer) return server;
                if (token === GrpcProtoLoader) return loader;
                if (token === GrpcDefinitionGenerator) return generator;
                if (token === GrpcReflectionLoader) return reflection;
                if (token === HealthEngine) return { checkApp: jest.fn() };
                return {};
            })
        };
        const container = { bind: jest.fn(), unbind: jest.fn() };
        const logger = { child: jest.fn().mockReturnThis(), info: jest.fn(), debug: jest.fn() };
        const plugin = new GrpcPlugin(logger as any, injector as any);
        const context: any = { container, config };
        return { plugin, server, instance, loader, reflection, container, logger, context };
    };
    const options = (values: object = {}) => GrpcPluginOptionsFactory.create({ protos: [{ file: 'a.proto' }], ...values });

    afterEach(() => {
        jest.restoreAllMocks();
        GrpcErrorMapper.configure({});
    });

    it('requires options', async () => {
        await expect(createPlugin().plugin.onRegister({} as any)).rejects.toThrow();
    });

    it('registers the bindings, the definitions, the server and the health service, then starts and stops', async () => {
        const configure = jest.spyOn(GrpcErrorMapper, 'configure');
        const test = createPlugin();
        await test.plugin.onRegister(test.context, options({ maskErrors: false }));

        expect(configure).toHaveBeenCalledWith({ maskErrors: false });
        expect(test.loader.load).toHaveBeenCalledWith([{ file: 'a.proto' }], '/app', undefined);
        expect(test.server.create).toHaveBeenCalledWith(definitions, expect.anything());
        expect(test.server.createCredentials).toHaveBeenCalledWith({ type: 'insecure' }, '/app');
        expect(test.instance.addService).toHaveBeenCalledTimes(1);
        expect(test.reflection.addToServer).not.toHaveBeenCalled();
        for (const token of [GRPC_OPTIONS, GRPC_DEFINITIONS, GRPC_SERVER]) {
            expect(test.container.bind).toHaveBeenCalledWith(expect.objectContaining({ token }));
        }
        expect(test.logger.debug).toHaveBeenCalledWith('Registered gRPC method /a.Service/Get for Handler.get');

        await test.plugin.onStart();
        expect(test.server.bind).toHaveBeenCalledWith('0.0.0.0:50051', 'creds');
        await test.plugin.onStop();
        expect(test.server.shutdown).toHaveBeenCalledWith(5000);
    });

    it('uses the defaults without the options factory, and adds the reflection services', async () => {
        const test = createPlugin({});
        await test.plugin.onRegister(test.context, { plugin: GrpcPlugin, protos: [], reflection: true, health: false } as any);
        expect(test.loader.load).toHaveBeenCalledWith([], process.cwd(), undefined);
        expect(test.server.createCredentials).toHaveBeenCalledWith({ type: 'insecure' }, process.cwd());
        expect(test.instance.addService).not.toHaveBeenCalled();
        expect(test.reflection.addToServer).toHaveBeenCalledWith(test.instance, {});

        await test.plugin.onStart();
        expect(test.server.bind).toHaveBeenCalledWith('0.0.0.0:50051', 'creds');

        const withHealth = createPlugin({});
        await withHealth.plugin.onRegister(withHealth.context, { plugin: GrpcPlugin, protos: [], url: '127.0.0.1:0' } as any);
        expect(withHealth.instance.addService).toHaveBeenCalledTimes(1);
    });

    it('stops without being registered', async () => {
        await expect(createPlugin().plugin.onStop()).resolves.toBeUndefined();
    });

    describe('timeouts', () => {
        it('registers the resolver, and the default timeout only when timeout is enabled', async () => {
            const generator = jest.spyOn(TimeoutGenerator, 'registerTimeout');
            const processor = jest.spyOn(TimeoutProcessor, 'registerTimeout');
            const test = createPlugin();
            await test.plugin.onRegister(test.context, options());
            expect(generator).not.toHaveBeenCalled();
            expect(processor).toHaveBeenCalledWith(ExecutionTransport.Grpc, expect.anything());

            await test.plugin.onRegister(test.context, options({ timeout: true, timeoutOptions: { time: 250 } }));
            expect(generator).toHaveBeenLastCalledWith(ExecutionTransport.Grpc, 250);
            await test.plugin.onRegister(test.context, options({ timeout: true, timeoutOptions: undefined }));
            expect(generator).toHaveBeenLastCalledWith(ExecutionTransport.Grpc, 5000);
        });
    });

    describe('rate limits and cache', () => {
        it('removes the rate limits and the guard when rateLimit is disabled, and registers the cache store on start', async () => {
            const generator = jest.spyOn(RateLimitGenerator, 'registerRateLimit');
            const store = jest.spyOn(RateLimitProcessor, 'registerRateLimitStore');
            const cacheStore = jest.spyOn(CacheProcessor, 'registerCacheStore');
            const remove = jest.spyOn(ClassRegistry, 'remove');
            const test = createPlugin();
            await test.plugin.onRegister(test.context, options());
            await test.plugin.onStart();

            expect(generator).toHaveBeenCalledWith(ExecutionTransport.Grpc);
            expect(remove).toHaveBeenCalledWith(GrpcRateLimitGuard);
            expect(test.container.unbind).toHaveBeenCalledWith(GrpcRateLimitGuard);
            expect(store).not.toHaveBeenCalled();
            expect(cacheStore).toHaveBeenCalledWith(ExecutionTransport.Grpc, expect.anything());
        });

        it('registers the limits, the resolver and the stores when rateLimit is enabled', async () => {
            const generator = jest.spyOn(RateLimitGenerator, 'registerRateLimit');
            const store = jest.spyOn(RateLimitProcessor, 'registerRateLimitStore');
            const cacheStore = jest.spyOn(CacheProcessor, 'registerCacheStore');
            const rateLimitStore = new InMemoryRateLimitStore();
            const cacheProvider = jest.fn().mockResolvedValue('cache-store');
            const test = createPlugin();
            await test.plugin.onRegister(
                test.context,
                options({
                    rateLimit: true,
                    rateLimitOptions: { ttl: 1_000, limit: 3, store: async () => rateLimitStore },
                    cacheOptions: { store: cacheProvider }
                })
            );
            expect(generator).toHaveBeenCalledWith(ExecutionTransport.Grpc, { ttl: 1_000, limit: 3 });

            await test.plugin.onStart();
            expect(store).toHaveBeenCalledWith(ExecutionTransport.Grpc, rateLimitStore);
            expect(cacheProvider).toHaveBeenCalledWith('cache', test.context);
            expect(cacheStore).toHaveBeenCalledWith(ExecutionTransport.Grpc, 'cache-store');
        });

        it('uses an in-memory store by default', async () => {
            const store = jest.spyOn(RateLimitProcessor, 'registerRateLimitStore');
            const test = createPlugin();
            await test.plugin.onRegister(test.context, options({ rateLimit: true }));
            await test.plugin.onStart();
            expect(store).toHaveBeenCalledWith(ExecutionTransport.Grpc, expect.any(InMemoryRateLimitStore));
        });
    });
});
