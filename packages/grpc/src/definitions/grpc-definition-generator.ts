import { ClassType, Generator, Metadata, MetadataKeys } from '@axisparkjs/common';
import { ClassRegistry, Inject, Injectable, ScopedContainerManager } from '@axisparkjs/di';
import { ExecutionTransport, ParameterMetadata } from '@axisparkjs/engine';
import { Logger } from '@axisparkjs/logger';
import type { ServerUnaryCall } from '@grpc/grpc-js';
import type { MethodDefinition, PackageDefinition } from '@grpc/proto-loader';
import { GRPC_LOGGER } from '../di/tokens';
import { GrpcEngine } from '../engine';
import { GrpcErrorSender, GrpcInternalError } from '../implementations';
import { GrpcMethodMetadata, GrpcServiceMetadata } from '../metadata';
import { GrpcCallSignal, GrpcContext, GrpcParameter, GrpcPeer } from '../types';
import { GrpcDefinitionError } from './grpc-definition-error';
import { GrpcDefinitions } from './grpc-definitions';
import { GrpcHandler } from './grpc-handler';
import { GrpcMethodDefinition } from './grpc-method-definition';

type ServiceMethods = Record<string, MethodDefinition<unknown, unknown>>;

/**
 * A generator for creating the gRPC method definitions of the classes decorated with `@GrpcService()`, checked against the protos.
 */
@Injectable()
export class GrpcDefinitionGenerator implements Generator<GrpcDefinitions> {
    constructor(
        private readonly grpcEngine: GrpcEngine,
        private readonly scopedContainerManager: ScopedContainerManager,
        @Inject(GRPC_LOGGER) private readonly logger: Logger
    ) {}

    /**
     * Generates the method definitions from the metadata of the scanned classes. The methods of the protos without a handler are logged
     * with a warning: `@grpc/grpc-js` answers them with `UNIMPLEMENTED`.
     * @param packageDefinition The definitions loaded from the protos.
     * @returns The package definition and the implemented methods.
     * @throws GrpcDefinitionError when a service or a method does not exist in the protos, two handlers implement the same method, or a
     * handler injects `@GrpcRequest()` in a client streaming method or `@GrpcStream()` in a method without a request stream.
     */
    async generate(packageDefinition: PackageDefinition): Promise<GrpcDefinitions> {
        const methods: GrpcMethodDefinition[] = [];
        const byPath = new Map<string, GrpcMethodDefinition>();
        const services = new Set<string>();

        for (const target of ClassRegistry.getWithMetadata(MetadataKeys.GRPC_SERVICE)) {
            const serviceMetadata = Metadata.get<GrpcServiceMetadata>(MetadataKeys.GRPC_SERVICE, target) as GrpcServiceMetadata;
            const service = this.findService(packageDefinition, serviceMetadata.name, target);
            services.add(serviceMetadata.name);

            for (const metadata of Metadata.get<GrpcMethodMetadata[]>(MetadataKeys.GRPC_METHOD, target) ?? []) {
                const definition = this.generateMethod(serviceMetadata.name, service, { ...metadata, target });
                const previous = byPath.get(definition.path);
                if (previous) {
                    throw new GrpcDefinitionError(
                        `Duplicate gRPC method '${definition.path}' in ${this.handlerName(previous)} and ${this.handlerName(definition)}`
                    );
                }
                byPath.set(definition.path, definition);
                methods.push(definition);
            }
        }

        for (const service of services) {
            for (const method of Object.values(packageDefinition[service] as ServiceMethods)) {
                if (!byPath.has(method.path)) await this.logger.warn(`The gRPC method ${method.path} has no handler, so it answers UNIMPLEMENTED`);
            }
        }
        return { packageDefinition, methods };
    }

    private findService(packageDefinition: PackageDefinition, name: string, target: ClassType): ServiceMethods {
        const service = packageDefinition[name];
        if (!service || 'format' in service) throw new GrpcDefinitionError(`Unknown gRPC service '${name}' in ${target.name}`);
        return service as unknown as ServiceMethods;
    }

    private generateMethod(service: string, methods: ServiceMethods, metadata: GrpcMethodMetadata): GrpcMethodDefinition {
        const method = methods[metadata.name];
        if (!method) {
            throw new GrpcDefinitionError(
                `Unknown gRPC method '${metadata.name}' of the service '${service}' in ${metadata.target.name}.${String(metadata.propertyKey)}`
            );
        }

        const definition: GrpcMethodDefinition = new GrpcMethodDefinition(
            metadata.target,
            metadata.propertyKey,
            service,
            metadata.name,
            method.path,
            method.requestStream,
            method.responseStream,
            this.createHandler(() => definition)
        );
        this.assertParameters(definition);
        return definition;
    }

    private assertParameters(definition: GrpcMethodDefinition): void {
        const parameters = Metadata.get<ParameterMetadata[]>(MetadataKeys.PARAMETER, definition.target, definition.propertyKey) ?? [];
        const handler = this.handlerName(definition);
        if (definition.requestStream && parameters.some((parameter) => parameter.parameter === GrpcParameter.Request)) {
            throw new GrpcDefinitionError(`${handler} uses @GrpcRequest(), but '${definition.path}' receives a stream: use @GrpcStream()`);
        }
        if (!definition.requestStream && parameters.some((parameter) => parameter.parameter === GrpcParameter.Stream)) {
            throw new GrpcDefinitionError(`${handler} uses @GrpcStream(), but '${definition.path}' receives one message: use @GrpcRequest()`);
        }
    }

    private createHandler(getDefinition: () => GrpcMethodDefinition): GrpcHandler {
        return async (call, callback) => {
            const definition = getDefinition();
            const peer = call.getPeer();
            const context: GrpcContext = {
                call,
                callback,
                definition,
                metadata: call.metadata,
                peer,
                remoteAddress: new GrpcPeer(peer).address,
                request: definition.requestStream ? undefined : (call as ServerUnaryCall<unknown, unknown>).request,
                target: definition.target,
                propertyKey: definition.propertyKey,
                scopedContainer: this.scopedContainerManager.create(),
                transport: ExecutionTransport.Grpc,
                signal: new GrpcCallSignal(call).signal,
                error: undefined,
                response: undefined
            };

            try {
                await this.grpcEngine.execute(context);
            } catch (error) {
                await this.logger.error(`Unexpected error handling the gRPC call ${definition.path}`, error instanceof Error ? error : undefined);
            }
            // The call is always answered, also when the execution failed outside the handler and its filters.
            if (!context.response && !call.cancelled) GrpcErrorSender.send(context, new GrpcInternalError('Internal server error'));
        };
    }

    private handlerName(definition: GrpcMethodDefinition): string {
        return `${definition.target.name}.${String(definition.propertyKey)}`;
    }
}
