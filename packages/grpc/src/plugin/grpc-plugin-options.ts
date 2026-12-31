import { PluginOptions } from '@axisparkjs/core';
import { StoreProvider } from '@axisparkjs/store';
import type { ChannelOptions } from '@grpc/grpc-js';
import type { Options as ProtoLoaderOptions } from '@grpc/proto-loader';
import type { GrpcContext } from '../types/grpc-context';

/**
 * A proto file loaded by the gRPC plugin.
 */
export interface GrpcProtoFile {
    /** The path of the proto file, relative to the base path of the application. */
    file: string;
    /** The directories where the imports of the proto are searched, relative to the base path of the application. */
    includeDirs?: string[];
}

/**
 * The credentials of the gRPC server: `insecure` (plain text), or `tls` with the paths of the certificates, relative to the base path of
 * the application. The files are read when the plugin is registered.
 */
export type GrpcCredentialsOptions =
    | { type: 'insecure' }
    | {
          type: 'tls';
          /** The path of the root certificates used to verify the client certificates. */
          rootCerts?: string;
          /** The path of the certificate chain of the server. */
          certChain: string;
          /** The path of the private key of the server. */
          privateKey: string;
          /** Whether the clients must present a certificate signed by the root certificates. Defaults to false. */
          checkClientCertificate?: boolean;
      };

/**
 * Options for configuring the timeouts of the gRPC calls.
 */
export interface GrpcTimeoutOptions {
    /** The default timeout in milliseconds. Defaults to 5000. */
    time?: number;
    /** The details of the `DEADLINE_EXCEEDED` status. By default, it is `Request timed out after <time>ms`. */
    message?: string | ((time: number) => string);
}

/**
 * How the rate limits identify the clients of the gRPC calls: by `'address'` (the IP address of the peer, falling back to the peer), by
 * `'peer'`, by the value of a metadata key (`'metadata:x-api-key'`), or with a function.
 */
export type GrpcRateLimitBy = 'address' | 'peer' | `metadata:${string}` | ((context: GrpcContext) => string | Promise<string>);

/**
 * Options for configuring the rate limits of the gRPC calls.
 */
export interface GrpcRateLimitOptions {
    /** The sliding time window in milliseconds. Defaults to 60000. */
    ttl?: number;
    /** The maximum number of calls allowed in the window, per client and method. Defaults to 100. */
    limit?: number;
    /** The details of the `RESOURCE_EXHAUSTED` status. The function receives the milliseconds until the client can call again. */
    message?: string | ((retryAfterMs: number) => string);
    /** How the clients are identified. Defaults to `'address'`. */
    by?: GrpcRateLimitBy;
    /** The provider of the store that counts the calls, called when the plugin starts. Defaults to `MemoryStore()`. */
    store?: StoreProvider<'rate-limit'>;
}

/**
 * Options for configuring the cache of the gRPC calls.
 */
export interface GrpcCacheOptions {
    /** The default time to live of the cached responses, in milliseconds. */
    ttl?: number;
    /** The provider of the store of the cached responses, called when the plugin starts. Defaults to `MemoryStore()`. */
    store?: StoreProvider<'cache'>;
}

/**
 * Options for configuring the gRPC plugin.
 */
export interface GrpcPluginOptions extends PluginOptions {
    /** The proto files that define the services. They are the contract: the kind of every method is read from them. */
    protos: GrpcProtoFile[];
    /** The address where the server listens. Defaults to `0.0.0.0:50051`. */
    url?: string;
    /** The credentials of the server. Defaults to `{ type: 'insecure' }`. */
    credentials?: GrpcCredentialsOptions;
    /** The options of `@grpc/proto-loader`. Defaults to `{ keepCase: false, longs: String, enums: String, defaults: true, oneofs: true }`. */
    loaderOptions?: ProtoLoaderOptions;
    /** The channel options of the `Server` of `@grpc/grpc-js`. */
    channelOptions?: ChannelOptions;
    /** The maximum size of a received message in bytes. Defaults to 4 MiB, the default of `@grpc/grpc-js`. */
    maxReceiveMessageLength?: number;
    /** The maximum size of a sent message in bytes. Unlimited by default. */
    maxSendMessageLength?: number;
    /** The milliseconds the server waits for the calls in progress when it stops, before cancelling them. Defaults to 5000. */
    shutdownTimeout?: number;
    /** Whether the details of the unknown errors are replaced by `Internal server error`. Defaults to true. */
    maskErrors?: boolean;
    /** Whether to serve the `grpc.health.v1.Health` service with the health checks of the application. Defaults to true. */
    health?: boolean;
    /** Whether to serve the server reflection services. It requires the `@grpc/reflection` package. Defaults to false. */
    reflection?: boolean;
    /** Whether every method has a default timeout. Defaults to false. `@Timeout()` works even when it is disabled. */
    timeout?: boolean;
    /** Options for configuring the timeouts. */
    timeoutOptions?: GrpcTimeoutOptions;
    /** Whether to apply rate limits to the gRPC calls. Defaults to false. */
    rateLimit?: boolean;
    /** The default rate limits and their store. */
    rateLimitOptions?: GrpcRateLimitOptions;
    /** The cache of the methods with `@Cache()`. Only unary methods are cached. */
    cacheOptions?: GrpcCacheOptions;
}
