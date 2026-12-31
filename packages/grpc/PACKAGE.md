# `@axisparkjs/grpc`

gRPC plugin of AxiSpark.js. It exposes the classes decorated with `@GrpcService()` as gRPC services, on [`@grpc/grpc-js`](https://www.npmjs.com/package/@grpc/grpc-js).

The transport is **proto-first**: the `.proto` files are the contract, and the kind of each method (unary, server streaming, client streaming or bidirectional streaming) is read from them, never declared in TypeScript.

## What the package does

- Implements the services of the protos with `@GrpcService()` classes and `@GrpcMethod()` methods, resolved through the dependency injection container.
- Resolves handler parameters with `@GrpcRequest()`, `@GrpcStream()`, `@GrpcMetadata()`, `@GrpcCall()` and `GrpcContext()`.
- Runs every call through the AxiSpark.js engine, like HTTP, WebSocket and MCP: middlewares, guards, interceptors, filters, pipes, `@Signal()`, timeouts, rate limits, cache, security and telemetry.
- Streams the responses of async generators with backpressure, and stops them when the client cancels the call.
- Answers every error with a gRPC status: `GrpcError` subclasses, validation errors, security errors, timeouts and HTTP errors are mapped, and the unknown errors are masked as `INTERNAL`.
- Serves the `grpc.health.v1.Health` service with the health checks of the application, and optionally the server reflection.
- Fails at startup, not at runtime, when a decorator does not match the protos.

## Install and register

```bash
npm install @axisparkjs/grpc
```

```proto title="protos/users/v1/users.proto"
syntax = "proto3";
package users.v1;

message GetUserRequest { string id = 1; }
message ListUsersRequest { int32 limit = 1; }
message User { string id = 1; string name = 2; }
message Chunk { bytes data = 1; }
message UploadResult { int32 size = 1; }
message ChatMessage { string text = 1; }

service UserService {
    rpc GetUser(GetUserRequest) returns (User);
    rpc ListUsers(ListUsersRequest) returns (stream User);
    rpc Upload(stream Chunk) returns (UploadResult);
    rpc Chat(stream ChatMessage) returns (stream ChatMessage);
}
```

```ts title="app.ts"
import { AxiSparkFactory } from '@axisparkjs/core';
import { GrpcPlugin, GrpcPluginOptionsFactory } from '@axisparkjs/grpc';

const app = AxiSparkFactory.create({ name: 'Users', basePath: __dirname });

app.use(
    GrpcPlugin,
    GrpcPluginOptionsFactory.create({
        protos: [{ file: 'protos/users/v1/users.proto' }],
        url: '0.0.0.0:50051'
    })
);
```

```ts title="user-grpc-service.ts"
import { Pipe, Signal, Timeout, ValidateSchema } from '@axisparkjs/engine';
import { GrpcMetadata, GrpcMethod, GrpcNotFoundError, GrpcRequest, GrpcService, GrpcStream } from '@axisparkjs/grpc';

@GrpcService('users.v1.UserService')
export class UserGrpcService {
    constructor(private readonly users: UserService) {}

    // Unary. The proto method name defaults to the PascalCase of the property: getUser -> GetUser.
    @GrpcMethod()
    @Timeout(2000)
    getUser(@GrpcRequest() @Pipe(ValidateSchema()) request: GetUserRequest, @GrpcMetadata('x-tenant') tenant: string | undefined) {
        const user = this.users.find(request.id, tenant);
        if (!user) throw new GrpcNotFoundError(`User '${request.id}' not found`);
        return user;
    }

    // Server streaming: return (or be) an AsyncIterable.
    @GrpcMethod('ListUsers')
    async *list(@GrpcRequest() request: ListUsersRequest, @Signal() signal: AbortSignal) {
        for await (const user of this.users.stream(request, signal)) yield user;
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
}
```

The paths of the protos and of the TLS certificates are relative to the base path of the application. The protos are not compiled by TypeScript: copy them next to the compiled files when you build the application. To type the messages, generate TypeScript types from the protos with tools such as [`ts-proto`](https://github.com/stephenh/ts-proto) or [`protoc-gen-es`](https://github.com/bufbuild/protobuf-es).

## Results

A unary or client streaming handler returns the response message (`undefined` and `null` send an empty message). A server or bidirectional streaming handler returns an `AsyncIterable`, such as an async generator: each item is written to the call, waiting when the client reads slower than the server writes, and the call ends when the iterable ends. When the client cancels the call, `@Signal()` is aborted and the iterator is closed with `return()`.

`GrpcResults.Ok(value, { metadata, trailers })` sends the metadata of the response before the first message and the trailers at the end. `GrpcResults.Error(error)` answers with an error.

## Errors

Throw a subclass of `GrpcError` to answer with its status, such as `GrpcNotFoundError`, `GrpcInvalidArgumentError` or `GrpcPermissionDeniedError`. The other errors are mapped by the global `GrpcReturnErrorFilter`:

| Error                                                      | Status                                                                      |
| ---------------------------------------------------------- | --------------------------------------------------------------------------- |
| `GrpcError`                                                | its code, message and metadata                                              |
| `PipeStepError`, such as the errors of `ValidateSchema()`  | `INVALID_ARGUMENT`                                                          |
| `AuthenticationError` / `AuthorizationError` (security)    | `UNAUTHENTICATED` / `PERMISSION_DENIED`                                     |
| `ExecutionTimeoutError`                                    | `DEADLINE_EXCEEDED`                                                         |
| HTTP errors (400, 401, 403, 404, 409, 412, 429, 501, 503)  | `INVALID_ARGUMENT`, `UNAUTHENTICATED`, `PERMISSION_DENIED`, `NOT_FOUND`... |
| any other error                                            | `INTERNAL`, with `Internal server error` while `maskErrors` is enabled      |

## Timeouts, rate limits and cache

- `@Timeout()` answers `DEADLINE_EXCEEDED`. With `timeout: true`, every method has the default timeout of `timeoutOptions.time` (5000 ms). For streaming responses, the timeout covers the execution until the handler returns the iterable, not the consumption of the stream. The deadline of the client is not an engine timeout: when it expires, the call is cancelled and `@Signal()` is aborted.
- `rateLimit: true` limits the calls per client and method, and answers `RESOURCE_EXHAUSTED` with the trailer `retry-after-ms`. `rateLimitOptions.by` identifies the clients by `'address'` (default), `'peer'`, `'metadata:<key>'` or a function.
- `@Cache()` caches the responses of unary methods, by the request message with its keys sorted. The calls with `authorization` or `cookie` metadata are not cached without a custom `key`, so the response of a user never reaches another one. To cache per user, include the user in the key: `@Cache({ key: (context) => (context as SecurityContext<User>).data?.id })`. Streaming methods are never cached.

## Health and reflection

With `health: true` (default), the server answers the `grpc.health.v1.Health` service: `Check` with an empty service answers with the health of the application (`SERVING`, `NOT_SERVING` or `UNKNOWN`), and `Watch` sends every change.

With `reflection: true`, the server answers the `grpc.reflection.v1` and `v1alpha` services, so tools such as `grpcurl` can list the services. Install the optional `@grpc/reflection` package:

```bash
npm install @grpc/reflection
```

## Security

Authenticators of `@axisparkjs/security` limited to the gRPC transport read the credentials from the metadata of the `GrpcContext`:

```ts
import { Injectable } from '@axisparkjs/di';
import { ExecutionContext, ExecutionTransport } from '@axisparkjs/engine';
import { GrpcContext } from '@axisparkjs/grpc';
import { Authenticator } from '@axisparkjs/security';

@Injectable()
export class GrpcBearerAuthenticator extends Authenticator {
    static override readonly transports = [ExecutionTransport.Grpc];

    async authenticate(context: ExecutionContext) {
        const authorization = (context as GrpcContext).metadata.get('authorization')[0];
        if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) return undefined;

        return this.tokenService.verify(authorization.slice('Bearer '.length));
    }
}
```

A secured call without valid credentials is answered with `UNAUTHENTICATED`, and a denied one with `PERMISSION_DENIED`.
