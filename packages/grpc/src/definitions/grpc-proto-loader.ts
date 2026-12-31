import { Injectable } from '@axisparkjs/di';
import { loadSync, Options, PackageDefinition } from '@grpc/proto-loader';
import { isAbsolute, join } from 'node:path';
import { GrpcProtoFile } from '../plugin/grpc-plugin-options';

/**
 * The default options of `@grpc/proto-loader`.
 */
export const DEFAULT_GRPC_LOADER_OPTIONS: Options = { keepCase: false, longs: String, enums: String, defaults: true, oneofs: true };

/**
 * Loads the proto files of the gRPC plugin with `@grpc/proto-loader`.
 */
@Injectable()
export class GrpcProtoLoader {
    /**
     * Loads every proto file and merges their definitions.
     * @param protos The proto files.
     * @param basePath The base path of the application, which the relative paths are resolved against.
     * @param options The options of `@grpc/proto-loader`, which replace the default options.
     * @returns The definitions of every proto.
     */
    public load(protos: GrpcProtoFile[], basePath: string, options?: Options): PackageDefinition {
        const resolve = (path: string) => (isAbsolute(path) ? path : join(basePath, path));
        let definition: PackageDefinition = {};
        for (const proto of protos) {
            const includeDirs = [...(options?.includeDirs ?? []), ...(proto.includeDirs ?? [])].map(resolve);
            definition = { ...definition, ...loadSync(resolve(proto.file), { ...(options ?? DEFAULT_GRPC_LOADER_OPTIONS), includeDirs }) };
        }
        return definition;
    }
}
