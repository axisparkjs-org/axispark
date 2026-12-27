import { Injectable } from '@axisparkjs/di';
import { Server, ServerCredentials, ServiceDefinition, UntypedServiceImplementation } from '@grpc/grpc-js';
import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { GrpcDefinitions } from '../definitions';
import { GrpcCredentialsOptions, GrpcPluginOptions } from '../plugin/grpc-plugin-options';
import { GrpcCall, GrpcCallback } from '../types';

/** The default milliseconds the server waits for the calls in progress when it stops. */
const DEFAULT_SHUTDOWN_TIMEOUT = 5_000;

/**
 * The gRPC server of the plugin, on `@grpc/grpc-js`. It registers a handler of the kind given by the protos for every method definition,
 * listens on the configured address and stops gracefully.
 */
@Injectable()
export class GrpcServer {
    private server?: Server;

    /**
     * The server of `@grpc/grpc-js`, once created.
     */
    public get instance(): Server | undefined {
        return this.server;
    }

    /**
     * Creates the server and adds the services of the definitions.
     * @param definitions The definitions of the protos and the implemented methods.
     * @param options The options of the plugin.
     * @returns The server of `@grpc/grpc-js`.
     */
    public create(
        definitions: GrpcDefinitions,
        options: Pick<GrpcPluginOptions, 'channelOptions' | 'maxReceiveMessageLength' | 'maxSendMessageLength'>
    ): Server {
        const server = new Server({
            ...(options.maxReceiveMessageLength === undefined ? {} : { 'grpc.max_receive_message_length': options.maxReceiveMessageLength }),
            ...(options.maxSendMessageLength === undefined ? {} : { 'grpc.max_send_message_length': options.maxSendMessageLength }),
            ...options.channelOptions
        });

        const implementations = new Map<string, UntypedServiceImplementation>();
        for (const method of definitions.methods) {
            const implementation = implementations.get(method.service) ?? {};
            implementation[method.name] = (call: GrpcCall, callback?: GrpcCallback) => void method.handler(call, callback);
            implementations.set(method.service, implementation);
        }
        for (const [service, implementation] of implementations) {
            server.addService(definitions.packageDefinition[service] as ServiceDefinition, implementation);
        }

        this.server = server;
        return server;
    }

    /**
     * Binds the server to an address and starts serving the calls.
     * @param url The address, such as `0.0.0.0:50051`. The port `0` binds a free port.
     * @param credentials The credentials of the server, created with `createCredentials()`.
     * @returns The bound port.
     */
    public async bind(url: string, credentials: ServerCredentials): Promise<number> {
        const server = this.getServer();
        return await new Promise<number>((resolve, reject) => {
            server.bindAsync(url, credentials, (error, port) => (error ? reject(error) : resolve(port)));
        });
    }

    /**
     * Stops the server: it waits for the calls in progress, and cancels them when they do not finish in time.
     * @param timeout The milliseconds to wait for the calls in progress. Defaults to 5000.
     */
    public async shutdown(timeout = DEFAULT_SHUTDOWN_TIMEOUT): Promise<void> {
        const server = this.server;
        if (!server) return;
        this.server = undefined;

        await new Promise<void>((resolve) => {
            const timer = setTimeout(() => {
                server.forceShutdown();
                resolve();
            }, timeout);
            server.tryShutdown(() => {
                clearTimeout(timer);
                resolve();
            });
        });
    }

    /**
     * Creates the credentials of the server, reading the files of the certificates.
     * @param credentials The credentials options of the plugin.
     * @param basePath The base path of the application, which the paths of the certificates are resolved against.
     * @returns The credentials of `@grpc/grpc-js`.
     */
    public createCredentials(credentials: GrpcCredentialsOptions, basePath: string): ServerCredentials {
        if (credentials.type === 'insecure') return ServerCredentials.createInsecure();

        const read = (path: string) => readFileSync(isAbsolute(path) ? path : join(basePath, path));
        return ServerCredentials.createSsl(
            credentials.rootCerts ? read(credentials.rootCerts) : null,
            [{ cert_chain: read(credentials.certChain), private_key: read(credentials.privateKey) }],
            credentials.checkClientCertificate ?? false
        );
    }

    private getServer(): Server {
        if (!this.server) throw new Error('The gRPC server has not been created');
        return this.server;
    }
}
