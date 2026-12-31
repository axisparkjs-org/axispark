import { Injectable } from '@axisparkjs/di';
import type { PackageDefinition } from '@grpc/proto-loader';
import type { Server } from '@grpc/grpc-js';

/** The members of the `ReflectionService` of `@grpc/reflection` used by the plugin. */
interface ReflectionServiceLike {
    addToServer(server: Pick<Server, 'addService'>): void;
}

/**
 * Loads the optional `@grpc/reflection` package, which serves the `grpc.reflection.v1` and `grpc.reflection.v1alpha` services.
 */
@Injectable()
export class GrpcReflectionLoader {
    /**
     * Adds the reflection services of the package definition to the server.
     * @param server The server of `@grpc/grpc-js`.
     * @param packageDefinition The definitions of the protos described by the reflection services.
     * @throws Error when `@grpc/reflection` is not installed.
     */
    public async addToServer(server: Server, packageDefinition: PackageDefinition): Promise<void> {
        let module: { ReflectionService: new (definition: PackageDefinition) => ReflectionServiceLike };
        try {
            module = await this.import();
        } catch (error) {
            throw new Error('The gRPC reflection requires the @grpc/reflection package. Install it with `npm install @grpc/reflection`.', {
                cause: error
            });
        }
        new module.ReflectionService(packageDefinition).addToServer(server);
    }

    /** Imports `@grpc/reflection`. */
    protected async import(): Promise<{ ReflectionService: new (definition: PackageDefinition) => ReflectionServiceLike }> {
        return await import('@grpc/reflection');
    }
}
