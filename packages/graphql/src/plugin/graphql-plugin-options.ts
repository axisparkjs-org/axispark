import { PluginOptions } from '@axisparkjs/core';
import { TrustProxyOption } from '@axisparkjs/http';
import { StoreProvider } from '@axisparkjs/store';
import type { ValidationRule } from 'graphql';
import type { GraphQLContext } from '../types/graphql-context';

/**
 * Options of the subscriptions over WebSocket, served with the `graphql-transport-ws` protocol of `graphql-ws`.
 */
export interface GraphQLSubscriptionOptions {
    /** The path of the WebSocket endpoint. Defaults to the path of the HTTP endpoint. */
    path?: string;
    /** The milliseconds a client has to send its `connection_init` message. Defaults to 3000, the default of `graphql-ws`. */
    connectionInitWaitTimeout?: number;
}

/**
 * Options for configuring the timeouts of the GraphQL fields.
 */
export interface GraphQLTimeoutOptions {
    /** The default timeout in milliseconds. Defaults to 5000. */
    time?: number;
    /** The message of the `TIMEOUT` error. By default, it is `Request timed out after <time>ms`. */
    message?: string | ((time: number) => string);
}

/**
 * How the rate limits identify the clients: by `'address'` (the remote address of the request) or with a function.
 */
export type GraphQLRateLimitBy = 'address' | ((context: GraphQLContext) => string | Promise<string>);

/**
 * Options for configuring the rate limits of the GraphQL root fields.
 */
export interface GraphQLRateLimitOptions {
    /** The sliding time window in milliseconds. Defaults to 60000. */
    ttl?: number;
    /** The maximum number of executions allowed in the window, per client and root field. Defaults to 100. */
    limit?: number;
    /** The message of the `RATE_LIMITED` error. The function receives the milliseconds until the client can try again. */
    message?: string | ((retryAfterMs: number) => string);
    /** How the clients are identified. Defaults to `'address'`. */
    by?: GraphQLRateLimitBy;
    /** The provider of the store that counts the executions, called when the plugin starts. Defaults to `MemoryStore()`. */
    store?: StoreProvider<'rate-limit'>;
}

/**
 * Options for configuring the cache of the GraphQL queries.
 */
export interface GraphQLCacheOptions {
    /** The default time to live of the cached results, in milliseconds. */
    ttl?: number;
    /** The provider of the store of the cached results, called when the plugin starts. Defaults to `MemoryStore()`. */
    store?: StoreProvider<'cache'>;
}

/**
 * Options for configuring the GraphQL plugin.
 */
export interface GraphQLPluginOptions extends PluginOptions {
    /**
     * The schema in SDL, or the paths or globs of the files of the schema, relative to the base path of the application. A string without
     * whitespace is a path or a glob; the files are concatenated in the order of their sorted paths.
     */
    schema: string | string[];
    /** The path of the endpoint. When it is mounted on the HTTP plugin server, the base path of the HTTP plugin is prepended. Defaults to `/graphql`. */
    path?: string;
    /** Whether to mount the endpoint on the HTTP plugin server instead of opening its own port. It requires the HTTP plugin. Defaults to false. */
    useHttpPluginServer?: boolean;
    /** The port of the standalone server, used when `useHttpPluginServer` is false. Defaults to 4000. */
    port?: number;
    /** The subscriptions over WebSocket, served when the schema has a subscription type. `false` disables them. */
    subscriptions?: false | GraphQLSubscriptionOptions;
    /** Whether `GET <path>` with `Accept: text/html` serves a GraphiQL page, loaded from a CDN. Defaults to false. */
    graphiql?: boolean;
    /** Whether the schema can be introspected. Defaults to true. */
    introspection?: boolean;
    /** The maximum depth of the selections of an operation. Deeper documents are rejected with `BAD_USER_INPUT`. Unlimited by default. */
    maxDepth?: number;
    /** Validation rules added to the rules of the GraphQL specification. */
    validationRules?: ValidationRule[];
    /** Whether the message of the unknown errors is replaced by `Internal server error`. Defaults to true. */
    maskErrors?: boolean;
    /**
     * The proxies trusted to resolve the address of a client from the `X-Forwarded-For` header, with the same values as the `trustProxy`
     * option of the HTTP plugin. Defaults to the `trustProxy` option of the HTTP plugin with `useHttpPluginServer`, and to `false` otherwise.
     */
    trustProxy?: TrustProxyOption;
    /** Whether every field has a default timeout. Defaults to false. `@Timeout()` works even when it is disabled. */
    timeout?: boolean;
    /** Options for configuring the timeouts. */
    timeoutOptions?: GraphQLTimeoutOptions;
    /** Whether to apply rate limits to the root fields. Defaults to false. */
    rateLimit?: boolean;
    /** The default rate limits and their store. */
    rateLimitOptions?: GraphQLRateLimitOptions;
    /** The cache of the fields with `@Cache()`. Only queries are cached by default. */
    cacheOptions?: GraphQLCacheOptions;
}
