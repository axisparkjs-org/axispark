import { credentials, loadPackageDefinition, Server, ServerCredentials, status } from '@grpc/grpc-js';
import { join } from 'node:path';
import { GrpcProtoLoader } from '../definitions';
import { GrpcReflectionLoader } from './grpc-reflection-loader';
import { GrpcServer } from './grpc-server';

const packageDefinition = new GrpcProtoLoader().load([{ file: 'users.proto' }], join(__dirname, '../../test'));
const method = (name: string, handler: jest.Mock) => ({ service: 'test.v1.UserService', name, handler });

describe('GrpcServer', () => {
    let server: GrpcServer;
    afterEach(async () => await server?.shutdown(100));

    it('serves the methods of the definitions and answers UNIMPLEMENTED for the others', async () => {
        const handler = jest.fn(async (_call, callback) => callback(null, {}));
        server = new GrpcServer();
        const instance = server.create(
            { packageDefinition, methods: [method('GetUser', handler)] as any },
            { maxReceiveMessageLength: 10, maxSendMessageLength: 10, channelOptions: {} }
        );
        expect(server.instance).toBe(instance);
        const port = await server.bind('127.0.0.1:0', ServerCredentials.createInsecure());

        const definition = loadPackageDefinition(packageDefinition) as any;
        const client = new definition.test.v1.UserService(`127.0.0.1:${port}`, credentials.createInsecure());
        const call = (name: string) => new Promise((resolve) => client[name]({}, (error: unknown, response: unknown) => resolve(error ?? response)));
        try {
            await expect(call('GetUser')).resolves.toEqual({});
            await expect(call('Upload')).resolves.toMatchObject({ code: status.UNIMPLEMENTED });
            expect(handler).toHaveBeenCalledTimes(1);
        } finally {
            client.close();
        }
    });

    it('creates insecure and TLS credentials', () => {
        server = new GrpcServer();
        expect(server.createCredentials({ type: 'insecure' }, '/')).toBeInstanceOf(ServerCredentials);
        const createSsl = jest.spyOn(ServerCredentials, 'createSsl').mockReturnValue('tls' as any);
        const base = join(__dirname, '../../test');
        try {
            expect(server.createCredentials({ type: 'tls', certChain: 'users.proto', privateKey: join(base, 'users.proto') }, base)).toBe('tls');
            expect(createSsl).toHaveBeenLastCalledWith(null, [{ cert_chain: expect.any(Buffer), private_key: expect.any(Buffer) }], false);
            server.createCredentials(
                { type: 'tls', rootCerts: 'users.proto', certChain: 'users.proto', privateKey: 'users.proto', checkClientCertificate: true },
                base
            );
            expect(createSsl).toHaveBeenLastCalledWith(expect.any(Buffer), expect.any(Array), true);
        } finally {
            createSsl.mockRestore();
        }
    });

    it('fails to bind before the server is created, or on a bad address', async () => {
        server = new GrpcServer();
        await expect(server.bind('127.0.0.1:0', ServerCredentials.createInsecure())).rejects.toThrow('The gRPC server has not been created');
        server.create({ packageDefinition, methods: [] }, {});
        await expect(server.bind('bad-scheme:///nowhere', ServerCredentials.createInsecure())).rejects.toBeDefined();
    });

    it('forces the shutdown when the calls do not finish in time', async () => {
        server = new GrpcServer();
        const instance = server.create({ packageDefinition, methods: [] }, {});
        jest.spyOn(instance, 'tryShutdown').mockImplementation(() => undefined);
        const forceShutdown = jest.spyOn(instance, 'forceShutdown');
        await server.shutdown(10);
        expect(forceShutdown).toHaveBeenCalled();
        await server.shutdown();
    });
});

describe('GrpcReflectionLoader', () => {
    it('adds the reflection services to the server', async () => {
        const server = new Server();
        const addService = jest.spyOn(server, 'addService');
        await new GrpcReflectionLoader().addToServer(server, packageDefinition);
        expect(addService).toHaveBeenCalledTimes(2);
    });

    it('explains how to install @grpc/reflection when it is missing', async () => {
        class MissingReflectionLoader extends GrpcReflectionLoader {
            protected override async import(): Promise<never> {
                throw new Error("Cannot find module '@grpc/reflection'");
            }
        }
        await expect(new MissingReflectionLoader().addToServer(new Server(), packageDefinition)).rejects.toThrow('npm install @grpc/reflection');
    });
});
