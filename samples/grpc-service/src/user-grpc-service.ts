import { Cache, Pipe, RateLimit, Signal, Timeout, ValidateSchema } from '@axisparkjs/engine';
import { GrpcMetadata, GrpcMethod, GrpcNotFoundError, GrpcRequest, GrpcService, GrpcStream } from '@axisparkjs/grpc';
import { GetUserRequest, UserService } from './users';

@GrpcService('users.v1.UserService')
export class UserGrpcService {
    constructor(private readonly users: UserService) {}

    // Unary: GetUser, the PascalCase of the method name.
    @GrpcMethod()
    @Timeout(2000)
    getUser(@GrpcRequest() @Pipe(ValidateSchema()) request: GetUserRequest, @GrpcMetadata('x-tenant') tenant: string | undefined) {
        const user = this.users.find(request.id);
        if (!user) throw new GrpcNotFoundError(`User '${request.id}' not found`);
        return { ...user, tenant: tenant ?? '' };
    }

    // Server streaming: an async generator.
    @GrpcMethod('ListUsers')
    list(@GrpcRequest() request: { limit: number; delayMs: number }, @Signal() signal: AbortSignal) {
        return this.users.stream(request.limit, request.delayMs, signal);
    }

    // Client streaming.
    @GrpcMethod()
    async upload(@GrpcStream() chunks: AsyncIterable<{ data: Buffer }>) {
        let size = 0;
        for await (const chunk of chunks) size += chunk.data.length;
        return { size };
    }

    // Bidirectional streaming.
    @GrpcMethod()
    async *chat(@GrpcStream() messages: AsyncIterable<{ text: string }>) {
        for await (const message of messages) yield { text: `echo: ${message.text}` };
    }

    @GrpcMethod()
    @Timeout(50)
    async slow() {
        await new Promise((resolve) => setTimeout(resolve, 500));
        return {};
    }

    @GrpcMethod()
    fail() {
        throw new Error('The database password is wrong');
    }

    @GrpcMethod()
    @RateLimit({ limit: 2, ttl: 60_000 })
    limited() {
        return {};
    }

    // The calls with credentials are not cached without a custom key, so each user receives their own response.
    @GrpcMethod()
    @Cache({ ttl: 60_000 })
    currentUser(@GrpcMetadata('authorization') authorization: string | undefined) {
        return { name: `user ${authorization ?? 'anonymous'}` };
    }

    @GrpcMethod()
    wasCancelled() {
        return { cancelled: this.users.lastStreamCancelled };
    }
}
