# `@axisparkjs/graphql`

GraphQL plugin of AxiSpark.js. It serves a GraphQL API whose fields are resolved by the classes decorated with `@GraphQLResolver()`, with [`graphql-js`](https://www.npmjs.com/package/graphql), [`graphql-http`](https://www.npmjs.com/package/graphql-http) and [`graphql-ws`](https://www.npmjs.com/package/graphql-ws).

The transport is **schema-first**: the schema (SDL) is the contract, and the decorators bind methods to its fields. The types are never generated from TypeScript.

## What the package does

- Resolves the fields of the schema with `@Query()`, `@Mutation()`, `@Subscription()` and `@ResolveField()` methods of `@GraphQLResolver()` classes, resolved through the dependency injection container.
- Resolves handler parameters with `@Args()`, `@Parent()`, `@Info()`, `@GraphQLRequest()` and `GraphQLContext()`.
- Runs every decorated field through the AxiSpark.js engine, like HTTP, WebSocket, MCP and gRPC: middlewares, guards, interceptors, filters, pipes, `@Signal()`, timeouts, rate limits, cache, security and telemetry. The fields without a decorator keep the default resolver of `graphql-js`.
- Serves queries and mutations over HTTP (`GET` and `POST`, GraphQL over HTTP), and subscriptions over WebSocket (`graphql-transport-ws` protocol).
- Mounts the endpoint on the server of the `HttpPlugin`, next to its routes, the `WebSocketPlugin` and the `McpPlugin`, or opens its own port.
- Returns the errors of a field in `errors`, with its `path` and `extensions.code`, next to the partial `data`.
- Fails at startup, not at runtime, when a decorator does not match the schema.

## Install and register

```bash
npm install @axisparkjs/graphql graphql
```

`graphql` is a peer dependency: versions 16 and 17 are supported.

```graphql title="schema/schema.graphql"
type Query {
    user(id: ID!): User
    users: [User!]!
}

type Mutation {
    createUser(input: CreateUserInput!): User!
}

type Subscription {
    userCreated: User!
}

type User {
    id: ID!
    name: String!
    posts: [Post!]!
}

type Post {
    id: ID!
    title: String!
}

input CreateUserInput {
    name: String!
}
```

```ts title="app.ts"
import { AxiSparkFactory } from '@axisparkjs/core';
import { GraphQLPlugin, GraphQLPluginOptionsFactory } from '@axisparkjs/graphql';
import { HttpPlugin } from '@axisparkjs/http';
import { HttpPluginOptionsFactory } from '@axisparkjs/http-express';

const app = AxiSparkFactory.create({ name: 'Users', basePath: __dirname });

app.use(HttpPlugin, HttpPluginOptionsFactory.create({ basePath: '/api', port: 3000 }));
app.use(
    GraphQLPlugin,
    GraphQLPluginOptionsFactory.create({
        schema: 'schema/*.graphql',
        useHttpPluginServer: true // served at /api/graphql
    })
);
```

```ts title="user-resolver.ts"
import { Pipe, Signal, Timeout, ValidateSchema } from '@axisparkjs/engine';
import { Args, GraphQLNotFoundError, GraphQLResolver, Mutation, Parent, Query, ResolveField, Subscription } from '@axisparkjs/graphql';

@GraphQLResolver()
export class UserResolver {
    constructor(private readonly users: UserService) {}

    // The field name defaults to the method name.
    @Query()
    @Timeout(2000)
    async user(@Args('id') id: string) {
        const user = await this.users.find(id);
        if (!user) throw new GraphQLNotFoundError(`User ${id} not found`);
        return user;
    }

    @Mutation()
    createUser(@Args('input') @Pipe(ValidateSchema()) input: CreateUserInput) {
        return this.users.create(input);
    }

    // A subscription returns an AsyncIterable: each value is an event of the field.
    @Subscription()
    async *userCreated(@Signal() signal: AbortSignal) {
        for await (const user of this.users.created(signal)) yield user;
    }
}

// The methods of @ResolveField() resolve the fields of the type of the class.
@GraphQLResolver('User')
export class UserFieldsResolver {
    constructor(private readonly posts: PostService) {}

    @ResolveField()
    posts(@Parent() user: User) {
        return this.posts.byUser(user.id);
    }
}
```

The schema is an SDL string, or the paths and globs of its files, relative to the `basePath` of the application. The files are concatenated in the order of their sorted paths.

## Parameters

| Decorator           | Value                                                                                                 |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| `@Args()`           | Every argument of the field, as an object.                                                            |
| `@Args('name')`     | One argument. Combine it with `@Pipe(ValidateSchema())` to validate an input type with a class.       |
| `@Parent()`         | The object whose field is resolved. `undefined` for the root fields.                                  |
| `@Info()`           | The `GraphQLResolveInfo` of the field.                                                                |
| `@GraphQLRequest()` | The headers, the remote address and, for subscriptions, the `connectionParams` of the client.         |
| `GraphQLContext()`  | The whole `GraphQLContext`: operation, request, definition, parent, arguments, scoped container, etc. |
| `@Signal()`         | Aborted when the HTTP client disconnects, or when a subscription completes or its socket is closed.   |

## Operations and DataLoaders

Every field of an operation shares one scoped container, `GraphQLContext().scopedContainer`, and one signal. The container identifies the operation, so it batches the loads of a list of parents, the classic N+1 problem, with a DataLoader per operation:

```ts
import DataLoader from 'dataloader';
import { Injectable, ScopedContainer } from '@axisparkjs/di';

@Injectable()
export class PostLoaders {
    private readonly loaders = new WeakMap<ScopedContainer, DataLoader<string, Post[]>>();

    constructor(private readonly posts: PostService) {}

    of(scopedContainer: ScopedContainer) {
        let loader = this.loaders.get(scopedContainer);
        if (!loader) {
            loader = new DataLoader((userIds) => this.posts.byUsers(userIds));
            this.loaders.set(scopedContainer, loader);
        }
        return loader;
    }
}

@GraphQLResolver('User')
export class UserFieldsResolver {
    constructor(private readonly postLoaders: PostLoaders) {}

    @ResolveField()
    posts(@Parent() user: User, @GraphQLContext() context: GraphQLContext) {
        return this.postLoaders.of(context.scopedContainer).load(user.id);
    }
}
```

## Errors

A field that fails resolves to `null`, and its error is added to `errors` with its `path` and `extensions.code`; the rest of `data` is returned. Throw a `GraphQLRequestError`, or one of its subclasses, to choose the code:

| Error                         | Code                    |
| ----------------------------- | ----------------------- |
| `GraphQLBadUserInputError`    | `BAD_USER_INPUT`        |
| `GraphQLUnauthenticatedError` | `UNAUTHENTICATED`       |
| `GraphQLForbiddenError`       | `FORBIDDEN`             |
| `GraphQLNotFoundError`        | `NOT_FOUND`             |
| `GraphQLTimeoutError`         | `TIMEOUT`               |
| `GraphQLRateLimitedError`     | `RATE_LIMITED`          |
| `GraphQLInternalError`        | `INTERNAL_SERVER_ERROR` |

`new GraphQLRequestError(message, code, { extensions })` creates any other code. The other errors are mapped too:

- Validation errors of the pipes (`PipeStepError`): `BAD_USER_INPUT`.
- `AuthenticationError` and `AuthorizationError` of `@axisparkjs/security`: `UNAUTHENTICATED` and `FORBIDDEN`.
- `ExecutionTimeoutError`: `TIMEOUT`.
- HTTP errors with status 400, 401, 403, 404 and 429: `BAD_USER_INPUT`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND` and `RATE_LIMITED`.
- Any other error: `INTERNAL_SERVER_ERROR`, with the message `Internal server error` and logged. Set `maskErrors: false` to send its message.

The errors of the document itself, such as a syntax error, an unknown field or `maxDepth`, are answered by `graphql-http` before any field runs.

## Timeouts, rate limits and cache

- `@Timeout()` works on any field. `timeout: true` gives every field the default of `timeoutOptions.time`. For subscriptions, the timeout covers the execution until the handler returns its iterable, not the life of the subscription.
- `rateLimit: true` limits the root fields (queries, mutations and subscriptions) per client and field, identified by `rateLimitOptions.by`: `'address'` (default) or a function of the `GraphQLContext`. The `@ResolveField()` methods are never limited, so a list of parents does not consume the limit. `@RateLimit()` changes the limits of a field.
- `@Cache()` caches the queries by their arguments. The operations with credentials (an `Authorization` or `Cookie` header, or `connectionParams` over WebSocket) are not cached without a custom `key`, so the value of a user never reaches another one. To cache per user, include the user in the key: `@Cache({ key: (context) => (context as SecurityContext<User>).data?.id })`. The mutations and the `@ResolveField()` methods are cached only with a custom `key`, and the subscriptions never.

## Security

Authenticators of `@axisparkjs/security` limited to the GraphQL transport read the credentials from the request of the operation: the headers over HTTP, and the `connectionParams` of the WebSocket clients for subscriptions:

```ts
import { Injectable } from '@axisparkjs/di';
import { ExecutionContext, ExecutionTransport } from '@axisparkjs/engine';
import { GraphQLContext } from '@axisparkjs/graphql';
import { Authenticator } from '@axisparkjs/security';

@Injectable()
export class GraphQLBearerAuthenticator extends Authenticator {
    static override readonly transports = [ExecutionTransport.GraphQL];

    constructor(private readonly tokenService: TokenService) {
        super();
    }

    async authenticate(context: ExecutionContext) {
        const { headers, connectionParams } = (context as GraphQLContext).request;
        const authorization = headers.authorization ?? connectionParams?.authorization;
        if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) return undefined;

        return this.tokenService.verify(authorization.slice('Bearer '.length));
    }
}
```

A secured field without valid credentials fails with `UNAUTHENTICATED`, and a denied one with `FORBIDDEN`. Each secured field is checked, the `@ResolveField()` methods too, so a secured type cannot be reached through an unsecured parent.

## Options

| Option                | Default                       | Description                                                                                                                  |
| --------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `schema`              | required                      | The SDL, or the paths or globs of its files, relative to the `basePath` of the application.                                  |
| `path`                | `/graphql`                    | The path of the endpoint. With `useHttpPluginServer`, the `basePath` of the HTTP plugin is prepended.                        |
| `useHttpPluginServer` | `false`                       | Mounts the endpoint on the server of the `HttpPlugin`, which must be registered before.                                      |
| `port`                | `4000`                        | The port of its own server, without `useHttpPluginServer`. Other paths are answered with `404`.                              |
| `subscriptions`       | enabled                       | `{ path, connectionInitWaitTimeout }` of the WebSocket endpoint, served when the schema has a subscription type, or `false`. |
| `graphiql`            | `false`                       | Serves GraphiQL, loaded from a CDN, to the `GET` requests that accept `text/html`.                                           |
| `introspection`       | `true`                        | `false` rejects the introspection queries.                                                                                   |
| `maxDepth`            | unlimited                     | Rejects the documents with deeper selections with `BAD_USER_INPUT`. The introspection fields are not counted.                |
| `validationRules`     | `[]`                          | Validation rules added to the rules of the specification.                                                                    |
| `maskErrors`          | `true`                        | Hides the message of the unknown errors.                                                                                     |
| `trustProxy`          | the HTTP plugin's, or `false` | The proxies trusted to resolve the address of the clients from `X-Forwarded-For`, as in the HTTP plugin.                     |
| `timeout`             | `false`                       | Gives every field the default timeout of `timeoutOptions`.                                                                   |
| `timeoutOptions`      | `{ time: 5000 }`              | `time` and `message` of the timeouts.                                                                                        |
| `rateLimit`           | `false`                       | Limits the root fields.                                                                                                      |
| `rateLimitOptions`    | `{}`                          | `ttl`, `limit`, `message`, `by` and `store` of the rate limits.                                                              |
| `cacheOptions`        | `{}`                          | `ttl` and `store` of the cache.                                                                                              |

## Telemetry

The `TelemetryPlugin` records a span per decorated field, named `<operation type> <Type>.<field>`, such as `query Query.user`, with the `graphql.operation.type`, `graphql.operation.name` and `axispark.graphql.field` attributes. The root fields are `SERVER` spans, and the `@ResolveField()` methods are `INTERNAL` spans.
