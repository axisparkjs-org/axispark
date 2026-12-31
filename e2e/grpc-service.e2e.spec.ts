import { AxiSparkCore } from '@axisparkjs/core';
import { GrpcHealthProto, GrpcPlugin, GrpcPluginOptions } from '@axisparkjs/grpc';
import { app } from '@axisparkjs/samples/grpc-service/src/app';
import { credentials, loadPackageDefinition, Metadata, ServiceError, status } from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import path from 'node:path';
import { E2eTestFactory } from './support/e2e-test-factory';

type Client = Record<string, (...args: any[]) => any> & { close(): void };

describe('gRPC Service App', () => {
    const address = `127.0.0.1:${E2eTestFactory.portAt(1)}`;
    let axiSparkCore: AxiSparkCore;
    let users: Client;
    let greeter: Client;
    let health: Client;

    const unary = (client: Client, method: string, request: object, metadata = new Metadata()) =>
        new Promise<any>((resolve, reject) =>
            client[method](request, metadata, (error: ServiceError | null, response: unknown) => (error ? reject(error) : resolve(response)))
        );

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({ app });
        const grpc = axiSparkCore.used().find(({ type }) => type === GrpcPlugin);
        Object.assign(grpc?.options as GrpcPluginOptions, { url: address });
        await axiSparkCore.init();
        await axiSparkCore.run();

        const protos = path.join(__dirname, '../samples/grpc-service/src/protos');
        const definition = loadPackageDefinition(loadSync(path.join(protos, 'users/v1/users.proto'), { defaults: true })) as any;
        users = new definition.users.v1.UserService(address, credentials.createInsecure());
        greeter = new definition.users.v1.GreeterService(address, credentials.createInsecure());
        const healthDefinition = loadPackageDefinition(GrpcHealthProto.packageDefinition) as any;
        health = new healthDefinition.grpc.health.v1.Health(address, credentials.createInsecure());
    });

    afterAll(async () => {
        users?.close();
        greeter?.close();
        health?.close();
        await axiSparkCore?.destroy();
    });

    it('should answer a unary call with the request metadata', async () => {
        const metadata = new Metadata();
        metadata.set('x-tenant', 'acme');

        await expect(unary(users, 'GetUser', { id: '1' }, metadata)).resolves.toEqual({ id: '1', name: 'Ada Lovelace', tenant: 'acme' });
    });

    it('should not return the cached response of a user to another one', async () => {
        const ask = async (user?: string) => {
            const metadata = new Metadata();
            if (user) metadata.set('authorization', user);
            return (await unary(users, 'CurrentUser', {}, metadata)).name;
        };

        expect(await ask()).toBe('user anonymous');
        expect(await ask('Ada')).toBe('user Ada');
        expect(await ask('Grace')).toBe('user Grace');
        expect(await ask()).toBe('user anonymous');
    });

    it('should answer NOT_FOUND with a GrpcNotFoundError', async () => {
        await expect(unary(users, 'GetUser', { id: '9' })).rejects.toMatchObject({ code: status.NOT_FOUND, details: "User '9' not found" });
    });

    it('should answer INVALID_ARGUMENT when ValidateSchema fails', async () => {
        await expect(unary(users, 'GetUser', { id: '' })).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
    });

    it('should stream the responses of a server streaming call', async () => {
        const names: string[] = [];
        await new Promise<void>((resolve, reject) => {
            const call = users.ListUsers({ limit: 4 });
            call.on('data', (user: { name: string }) => names.push(user.name));
            call.on('end', resolve);
            call.on('error', reject);
        });

        expect(names).toEqual(['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Ada Lovelace']);
    });

    it('should receive the stream of a client streaming call', async () => {
        const result = await new Promise<any>((resolve, reject) => {
            const call = users.Upload((error: ServiceError | null, response: unknown) => (error ? reject(error) : resolve(response)));
            call.write({ data: Buffer.from('hello') });
            call.write({ data: Buffer.from(' world') });
            call.end();
        });

        expect(result).toEqual({ size: 11 });
    });

    it('should answer every message of a bidirectional streaming call', async () => {
        const call = users.Chat();
        const replies: string[] = [];
        const ended = new Promise<void>((resolve, reject) => {
            call.on('data', (message: { text: string }) => replies.push(message.text));
            call.on('end', resolve);
            call.on('error', reject);
        });
        call.write({ text: 'one' });
        call.write({ text: 'two' });
        call.end();
        await ended;

        expect(replies).toEqual(['echo: one', 'echo: two']);
    });

    it('should answer DEADLINE_EXCEEDED when the handler exceeds its @Timeout()', async () => {
        await expect(unary(users, 'Slow', {})).rejects.toMatchObject({ code: status.DEADLINE_EXCEEDED, details: 'Request timed out after 50ms' });
    });

    it('should mask the unknown errors as INTERNAL', async () => {
        await expect(unary(users, 'Fail', {})).rejects.toMatchObject({ code: status.INTERNAL, details: 'Internal server error' });
    });

    it('should answer UNIMPLEMENTED for the methods without a handler', async () => {
        await expect(unary(users, 'Unimplemented', {})).rejects.toMatchObject({ code: status.UNIMPLEMENTED });
    });

    it('should answer RESOURCE_EXHAUSTED with retry-after-ms when the rate limit is exceeded', async () => {
        await unary(users, 'Limited', {});
        await unary(users, 'Limited', {});
        const error = await unary(users, 'Limited', {}).catch((error: ServiceError) => error);

        expect(error).toMatchObject({ code: status.RESOURCE_EXHAUSTED, details: 'Too many requests. Please try again later.' });
        expect(Number(error.metadata.get('retry-after-ms')[0])).toBeGreaterThan(0);
    });

    it('should abort the signal of the handler when the client cancels the call', async () => {
        await new Promise<void>((resolve) => {
            const call = users.ListUsers({ limit: 100, delayMs: 20 });
            call.on('data', () => call.cancel());
            call.on('error', () => resolve());
        });
        await new Promise((resolve) => setTimeout(resolve, 100));

        await expect(unary(users, 'WasCancelled', {})).resolves.toEqual({ cancelled: true });
    });

    it('should run the gRPC guard for the gRPC calls only', async () => {
        await expect(unary(greeter, 'Greet', {})).rejects.toMatchObject({ code: status.UNAUTHENTICATED, details: 'Missing or invalid token' });

        const metadata = new Metadata();
        metadata.set('authorization', 'Bearer secret');
        await expect(unary(greeter, 'Greet', {}, metadata)).resolves.toEqual({ message: 'Hello!' });

        const response = await fetch(`${E2eTestFactory.url}/greetings`);
        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ message: 'Hello!' });
    });

    it('should answer the health checks', async () => {
        await expect(unary(health, 'Check', { service: '' })).resolves.toEqual({ status: 'SERVING' });
        await expect(unary(health, 'Check', { service: 'users.v1.UserService' })).resolves.toEqual({ status: 'SERVING' });
        await expect(unary(health, 'Check', { service: 'unknown.Service' })).rejects.toMatchObject({ code: status.NOT_FOUND });
    });
});
