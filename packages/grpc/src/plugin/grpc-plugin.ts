import { AxiSparkContext, HealthEngine, Plugin, PluginNotConfiguredError } from '@axisparkjs/core';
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
import { Logger } from '@axisparkjs/logger';
import { MemoryStore } from '@axisparkjs/store';
import { ServerCredentials } from '@grpc/grpc-js';
import { GrpcDefinitionGenerator, GrpcDefinitions, GrpcProtoLoader } from '../definitions';
import { GRPC_DEFINITIONS, GRPC_LOGGER, GRPC_OPTIONS, GRPC_SERVER } from '../di/tokens';
import { GrpcHealthService } from '../health';
import {
    GrpcCacheResolver,
    GrpcCallResolver,
    GrpcContextResolver,
    GrpcErrorMapper,
    GrpcMetadataResolver,
    GrpcRateLimitGuard,
    GrpcRateLimitResolver,
    GrpcRequestResolver,
    GrpcResultResolver,
    GrpcStreamResolver,
    GrpcTimeoutResolver
} from '../implementations';
import { GrpcReflectionLoader, GrpcServer } from '../server';
import { GrpcParameter } from '../types';
import { GrpcPluginOptions } from './grpc-plugin-options';

const DEFAULT_URL = '0.0.0.0:50051';
const DEFAULT_TIMEOUT = 5_000;

/**
 * A plugin for exposing the classes decorated with `@GrpcService()` as gRPC services. The protos are the contract: every call runs through
 * the execution engine, with the middlewares, guards, interceptors, filters, pipes, timeouts, rate limits and cache of HTTP.
 */
@Injectable()
export class GrpcPlugin extends Plugin {
    private context: AxiSparkContext;
    declare protected options: GrpcPluginOptions;
    private server: GrpcServer;
    private credentials: ServerCredentials;
    private health?: GrpcHealthService;

    constructor(
        private logger: Logger,
        private readonly injector: Injector
    ) {
        super();
    }

    async onRegister(context: AxiSparkContext, options?: GrpcPluginOptions): Promise<void> {
        if (!options) throw new PluginNotConfiguredError(GrpcPlugin.name);
        this.context = context;
        this.options = options;
        this.logger = this.logger.child('GrpcPlugin');

        this.context.container.bind({ token: GRPC_OPTIONS, useValue: this.options });
        this.context.container.bind({ token: GRPC_LOGGER, useValue: this.logger });
        GrpcErrorMapper.configure({ maskErrors: this.options.maskErrors });
        await this.registerImplementations();

        const definitions = await this.generateDefinitions();
        this.context.container.bind({ token: GRPC_DEFINITIONS, useValue: definitions });

        this.server = await this.injector.get(GrpcServer);
        const server = this.server.create(definitions, this.options);
        this.credentials = this.server.createCredentials(this.options.credentials ?? { type: 'insecure' }, this.basePath);
        if (this.options.health ?? true) {
            const services = [...new Set(definitions.methods.map((method) => method.service))];
            this.health = new GrpcHealthService(await this.injector.get(HealthEngine), services);
            server.addService(this.health.definition, this.health.implementation);
        }
        if (this.options.reflection) {
            const reflection = await this.injector.get(GrpcReflectionLoader);
            await reflection.addToServer(server, definitions.packageDefinition);
        }
        this.context.container.bind({ token: GRPC_SERVER, useValue: this.server });
        await this.logger.info(`Plugin registered`);
    }

    private get basePath(): string {
        return this.context.config.basePath ?? process.cwd();
    }

    private async registerImplementations(): Promise<void> {
        ResultProcessor.registerResult(ExecutionTransport.Grpc, await this.injector.get(GrpcResultResolver));
        if (this.options.timeout) TimeoutGenerator.registerTimeout(ExecutionTransport.Grpc, this.options.timeoutOptions?.time ?? DEFAULT_TIMEOUT);
        // The resolver is always registered, so the `@Timeout()` of a method works without a default timeout.
        TimeoutProcessor.registerTimeout(ExecutionTransport.Grpc, await this.injector.get(GrpcTimeoutResolver));
        await this.registerRateLimits();
        CacheGenerator.registerCache(ExecutionTransport.Grpc, { ttl: this.options.cacheOptions?.ttl });
        CacheProcessor.registerCache(ExecutionTransport.Grpc, await this.injector.get(GrpcCacheResolver));

        ParameterGenerator.registerParameter(GrpcParameter.Request, await this.injector.get(GrpcRequestResolver));
        ParameterGenerator.registerParameter(GrpcParameter.Stream, await this.injector.get(GrpcStreamResolver));
        ParameterGenerator.registerParameter(GrpcParameter.Metadata, await this.injector.get(GrpcMetadataResolver));
        ParameterGenerator.registerParameter(GrpcParameter.Call, await this.injector.get(GrpcCallResolver));
        ParameterGenerator.registerParameter(GrpcParameter.Context, await this.injector.get(GrpcContextResolver));
    }

    private async registerRateLimits(): Promise<void> {
        if (!this.options.rateLimit) {
            RateLimitGenerator.registerRateLimit(ExecutionTransport.Grpc);
            RateLimitProcessor.registerRateLimit(ExecutionTransport.Grpc);
            // The guard is removed, as the HTTP and WebSocket plugins do with their disabled components.
            ClassRegistry.remove(GrpcRateLimitGuard);
            this.context.container.unbind(GrpcRateLimitGuard);
            return;
        }

        RateLimitGenerator.registerRateLimit(ExecutionTransport.Grpc, { ttl: this.options.rateLimitOptions?.ttl, limit: this.options.rateLimitOptions?.limit });
        RateLimitProcessor.registerRateLimit(ExecutionTransport.Grpc, await this.injector.get(GrpcRateLimitResolver));
    }

    private async generateDefinitions(): Promise<GrpcDefinitions> {
        const loader = await this.injector.get(GrpcProtoLoader);
        const packageDefinition = loader.load(this.options.protos, this.basePath, this.options.loaderOptions);
        const generator = await this.injector.get(GrpcDefinitionGenerator);
        const definitions = await generator.generate(packageDefinition);

        for (const method of definitions.methods) {
            await this.logger.debug(`Registered gRPC method ${method.path} for ${method.target.name}.${String(method.propertyKey)}`);
        }
        const services = new Set(definitions.methods.map((method) => method.service)).size;
        await this.logger.info(`Registered ${definitions.methods.length} gRPC methods of ${services} services`);
        return definitions;
    }

    /** Creates the stores when the plugin starts, so a shared store can use the connections registered by other plugins. */
    private async registerStores(): Promise<void> {
        if (this.options.rateLimit) {
            const provider = this.options.rateLimitOptions?.store ?? MemoryStore();
            RateLimitProcessor.registerRateLimitStore(ExecutionTransport.Grpc, await provider('rate-limit', this.context));
        }
        const provider = this.options.cacheOptions?.store ?? MemoryStore();
        CacheProcessor.registerCacheStore(ExecutionTransport.Grpc, await provider('cache', this.context));
    }

    async onStart(): Promise<void> {
        await this.registerStores();
        const url = this.options.url ?? DEFAULT_URL;
        const port = await this.server.bind(url, this.credentials);
        await this.logger.info(`Plugin started. gRPC server listening on ${url} (port ${port})`);
    }

    async onStop(): Promise<void> {
        this.health?.stop();
        await this.server?.shutdown(this.options.shutdownTimeout);
        await this.logger.info(`Plugin stopped`);
    }
}
