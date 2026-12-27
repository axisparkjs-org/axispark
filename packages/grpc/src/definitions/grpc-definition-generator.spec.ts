import { ClassRegistry } from '@axisparkjs/di';
import { ExecutionTransport } from '@axisparkjs/engine';
import { status } from '@grpc/grpc-js';
import { join } from 'node:path';
import { FakeCall } from '../../test/fake-call';
import { GrpcMethod, GrpcService } from '../decorators';
import { GrpcRequest, GrpcStream } from '../implementations';
import { GrpcDefinitionError } from './grpc-definition-error';
import { GrpcDefinitionGenerator } from './grpc-definition-generator';
import { GrpcProtoLoader } from './grpc-proto-loader';

const packageDefinition = new GrpcProtoLoader().load([{ file: 'users.proto', includeDirs: ['.'] }], join(__dirname, '../../test'));

@GrpcService('test.v1.UserService')
class UserService {
    @GrpcMethod()
    getUser(@GrpcRequest() request: unknown) {
        return request;
    }

    @GrpcMethod('ListUsers')
    list() {}
}

@GrpcService('test.v1.UserService')
class UploadService {
    @GrpcMethod()
    upload(@GrpcStream() stream: unknown) {
        return stream;
    }
}

describe('GrpcProtoLoader', () => {
    it('loads the protos with the default options or the given ones', () => {
        expect(Object.keys(packageDefinition)).toEqual(expect.arrayContaining(['test.v1.UserService', 'test.v1.Empty']));
        const custom = new GrpcProtoLoader().load([{ file: join(__dirname, '../../test/users.proto') }], '/', { keepCase: true, includeDirs: ['/'] });
        expect(custom['test.v1.UserService']).toBeDefined();
    });
});

describe('GrpcDefinitionGenerator', () => {
    const logger = { warn: jest.fn(), error: jest.fn() };
    const createGenerator = (execute: jest.Mock = jest.fn()) =>
        new GrpcDefinitionGenerator({ execute } as any, { create: jest.fn().mockReturnValue({ scoped: true }) } as any, logger as any);
    const register = (...classes: unknown[]) => jest.spyOn(ClassRegistry, 'getWithMetadata').mockReturnValue(classes as any);

    afterEach(() => {
        jest.restoreAllMocks();
        logger.warn.mockClear();
        logger.error.mockClear();
    });

    it('generates the methods of every service class with the kind of the protos and warns about the methods without handler', async () => {
        register(UserService, UploadService);
        const { methods } = await createGenerator().generate(packageDefinition);

        expect(methods.map((method) => [method.target, method.name, method.path, method.requestStream, method.responseStream])).toEqual([
            [UserService, 'GetUser', '/test.v1.UserService/GetUser', false, false],
            [UserService, 'ListUsers', '/test.v1.UserService/ListUsers', false, true],
            [UploadService, 'Upload', '/test.v1.UserService/Upload', true, false]
        ]);
        expect(logger.warn).toHaveBeenCalledTimes(1);
        expect(logger.warn).toHaveBeenCalledWith('The gRPC method /test.v1.UserService/Chat has no handler, so it answers UNIMPLEMENTED');
    });

    it('accepts a service class without methods', async () => {
        @GrpcService('test.v1.UserService')
        class Empty {}
        register(Empty);
        await expect(createGenerator().generate(packageDefinition)).resolves.toMatchObject({ methods: [] });
        expect(logger.warn).toHaveBeenCalledTimes(4);
    });

    it('throws for an unknown service, which may also be a message', async () => {
        @GrpcService('test.v1.Missing')
        class Missing {}
        @GrpcService('test.v1.Empty')
        class Message {}

        register(Missing);
        await expect(createGenerator().generate(packageDefinition)).rejects.toThrow(
            new GrpcDefinitionError("Unknown gRPC service 'test.v1.Missing' in Missing")
        );
        register(Message);
        await expect(createGenerator().generate(packageDefinition)).rejects.toThrow(GrpcDefinitionError);
    });

    it('throws for an unknown method', async () => {
        @GrpcService('test.v1.UserService')
        class Unknown {
            @GrpcMethod()
            deleteUser() {}
        }
        register(Unknown);
        await expect(createGenerator().generate(packageDefinition)).rejects.toThrow(
            "Unknown gRPC method 'DeleteUser' of the service 'test.v1.UserService' in Unknown.deleteUser"
        );
    });

    it('throws for two handlers of the same method', async () => {
        @GrpcService('test.v1.UserService')
        class Duplicate {
            @GrpcMethod('GetUser')
            find() {}
        }
        register(UserService, Duplicate);
        await expect(createGenerator().generate(packageDefinition)).rejects.toThrow(
            "Duplicate gRPC method '/test.v1.UserService/GetUser' in UserService.getUser and Duplicate.find"
        );
    });

    it('throws for a parameter that does not match the kind of the method', async () => {
        @GrpcService('test.v1.UserService')
        class WrongRequest {
            @GrpcMethod()
            upload(@GrpcRequest() request: unknown) {
                return request;
            }
        }
        @GrpcService('test.v1.UserService')
        class WrongStream {
            @GrpcMethod()
            getUser(@GrpcStream() stream: unknown) {
                return stream;
            }
        }
        register(WrongRequest);
        await expect(createGenerator().generate(packageDefinition)).rejects.toThrow('WrongRequest.upload uses @GrpcRequest()');
        register(WrongStream);
        await expect(createGenerator().generate(packageDefinition)).rejects.toThrow('WrongStream.getUser uses @GrpcStream()');
    });

    describe('handlers', () => {
        it('runs the calls through the engine with their context', async () => {
            register(UserService, UploadService);
            const execute = jest.fn(async (context) => (context.response = { code: status.OK }));
            const { methods } = await createGenerator(execute).generate(packageDefinition);
            const call = new FakeCall('ipv4:10.0.0.1:5000');
            const callback = jest.fn();
            await methods[0].handler(call as any, callback);

            expect(execute).toHaveBeenCalledWith(
                expect.objectContaining({
                    call,
                    callback,
                    definition: methods[0],
                    metadata: call.metadata,
                    peer: 'ipv4:10.0.0.1:5000',
                    remoteAddress: '10.0.0.1',
                    request: { id: '1' },
                    target: UserService,
                    propertyKey: 'getUser',
                    scopedContainer: { scoped: true },
                    transport: ExecutionTransport.Grpc
                })
            );
            expect(execute.mock.calls[0][0].signal).toBeInstanceOf(AbortSignal);
            expect(callback).not.toHaveBeenCalled();

            await methods[2].handler(call as any, callback);
            expect(execute.mock.calls[1][0].request).toBeUndefined();
        });

        it('answers INTERNAL when the execution fails or answers nothing', async () => {
            register(UserService);
            const failing = jest.fn().mockRejectedValue(new Error('after step failed'));
            const { methods } = await createGenerator(failing).generate(packageDefinition);
            const callback = jest.fn();
            await methods[0].handler(new FakeCall() as any, callback);

            expect(logger.error).toHaveBeenCalledWith('Unexpected error handling the gRPC call /test.v1.UserService/GetUser', expect.any(Error));
            expect(callback).toHaveBeenCalledWith(expect.objectContaining({ code: status.INTERNAL, details: 'Internal server error' }));

            const throwingText = jest.fn().mockRejectedValue('text');
            const silent = await createGenerator(throwingText).generate(packageDefinition);
            await silent.methods[0].handler(new FakeCall() as any, jest.fn());
            expect(logger.error).toHaveBeenLastCalledWith(expect.any(String), undefined);
        });

        it('does not answer a cancelled call', async () => {
            register(UserService);
            const { methods } = await createGenerator(jest.fn()).generate(packageDefinition);
            const call = new FakeCall();
            call.cancelled = true;
            const callback = jest.fn();
            await methods[0].handler(call as any, callback);
            expect(callback).not.toHaveBeenCalled();
        });
    });
});
