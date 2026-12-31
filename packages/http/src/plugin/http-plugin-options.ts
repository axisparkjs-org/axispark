import { PluginOptions } from '@axisparkjs/core';
import { StoreProvider } from '@axisparkjs/store';
import { HttpAdapterClass } from '../adapter/http-adapter';
import { VersionType } from '../version';
import { HttpRequest } from '../types';

/**
 * Options for configuring the header-based version resolver.
 */
export interface HeaderVersionOptions {
    type: VersionType.Header;
    header: string;
}

/**
 * Options for configuring the media type-based version resolver.
 */
export interface MediaTypeVersionOptions {
    type: VersionType.MediaType;
    key: string;
}

/**
 * Options for configuring the URI-based version resolver.
 */
export interface UriVersionOptions {
    type: VersionType.Uri;
    defaultVersion?: string;
}

/**
 * Options for configuring the custom version resolver.
 */
export interface CustomVersionOptions {
    type: VersionType.Custom;
    resolver: (req: HttpRequest) => string | undefined;
}

/**
 * A union type for all possible version options.
 */
export type VersionOptions = HeaderVersionOptions | MediaTypeVersionOptions | UriVersionOptions | CustomVersionOptions;

/**
 * Options for configuring the timeout behavior.
 */
export interface TimeoutOptions {
    /**
     * The timeout duration in milliseconds.
     */
    time: number;
    /**
     * The message to display when a timeout occurs. By default, it will display a generic timeout message.
     */
    message?: string | ((time: number) => string);
}

/**
 * Options for configuring HTTP rate limiting.
 */
export interface RateLimitOptions {
    /** The sliding time window in milliseconds. */
    ttl: number;
    /** The maximum number of requests allowed in the window. */
    limit: number;
    /** The response message when a client exceeds the limit. The function receives milliseconds until the oldest request expires. */
    message?: string | ((time: number) => string);
    /**
     * The provider of the store that counts the requests, called when the plugin starts. Defaults to `MemoryStore()`, which keeps the
     * counters in the process. Use a shared provider, such as `RedisStore('NAME')` from `@axisparkjs/redis`, to share the limits between instances.
     */
    store?: StoreProvider<'rate-limit'>;
}

/**
 * Options for configuring the cache of the HTTP handlers decorated with `@Cache()`.
 */
export interface CacheOptions {
    /** Default time to live of the cached results in milliseconds, for the handlers whose `@Cache()` has no `ttl`. Defaults to 60 seconds. */
    ttl?: number;
    /**
     * The provider of the store of the cached results, called when the plugin starts. Defaults to `MemoryStore()`, which keeps the results
     * in the process. Use a shared provider, such as `RedisStore('NAME')` from `@axisparkjs/redis`, to share the cache between instances.
     */
    store?: StoreProvider<'cache'>;
}

/** The reason why a multipart upload was rejected. */
export type FileUploadLimitReason = 'fileSize' | 'files' | 'mimeType';

/**
 * Options for configuring file uploads (`multipart/form-data`).
 */
export interface FileUploadOptions {
    /**
     * Maximum size in bytes allowed per file.
     */
    maxFileSize: number;
    /**
     * Maximum number of files allowed per request.
     */
    maxFiles?: number;
    /**
     * Allowed MIME types (e.g. `['image/png', 'application/pdf']`). All allowed if omitted.
     */
    allowedMimeTypes?: string[];
    /**
     * The message to display when an upload limit is exceeded. By default, it will display a generic message.
     * The function receives the exceeded limit (bytes for `fileSize`, number of files for `files` and number of allowed MIME types for `mimeType`) and the reason.
     */
    message?: string | ((limit: number, reason: FileUploadLimitReason) => string);
}

/** Severity to apply to a route compatibility finding. */
export type RouteValidationAction = 'error' | 'warn' | 'ignore';

/** Options for validating declared HTTP routes during plugin registration. */
export interface RouteValidationOptions {
    /** Action for routes with the same method and normalized path. @default 'warn' */
    onDuplicate?: RouteValidationAction;
    /** Action for overlapping static and dynamic path segments. @default 'warn' */
    onAmbiguous?: RouteValidationAction;
    /** Action for routes shadowed by an earlier wildcard route. @default 'warn' */
    onUnreachable?: RouteValidationAction;
}

/**
 * The proxies whose `X-Forwarded-For` header is trusted to resolve the client address of a request.
 *
 * - `false`: no proxy is trusted, and the client address is the address of the socket.
 * - `true`: every proxy is trusted. Use it only when the application cannot be reached without the proxy.
 * - A number: the number of proxies between the client and the application.
 * - A string or string array: addresses or subnets of the trusted proxies, such as `'10.0.0.0/8'` or `'loopback'`. A string can contain several values separated by commas.
 */
export type TrustProxyOption = boolean | number | string | string[];

/**
 * Options for configuring the HTTP plugin.
 */
export interface HttpPluginOptions extends PluginOptions {
    /** Whether to validate route compatibility during plugin registration. Defaults to true. */
    routeValidation?: boolean;
    /** Actions to apply to each kind of route compatibility finding. */
    routeValidationOptions?: RouteValidationOptions;
    /**
     * The port on which the HTTP server will listen.
     */
    port: number;
    /**
     * The address on which the HTTP server will listen, such as `127.0.0.1` to accept only local connections.
     * Defaults to every network interface with both adapters: `::` when IPv6 is available, and `0.0.0.0` otherwise, as Node.js does.
     */
    host?: string;
    /**
     * The base path for the HTTP server.
     */
    basePath: string;
    /**
     * The proxies trusted to resolve the client address from the `X-Forwarded-For` header, used by `request.ip` and the rate limits.
     * Set it when the application runs behind a reverse proxy or a load balancer. Defaults to `false`.
     */
    trustProxy?: TrustProxyOption;
    /**
     * The HTTP adapter to use. Express or Fastify are supported.
     */
    adapter: HttpAdapterClass;
    /**
     * Whether to use the body parser middleware.
     */
    bodyParser: boolean;
    /**
     * Options for configuring the body parser middleware.
     */
    bodyParserOptions?: any;
    /**
     * Whether to use the URL-encoded middleware.
     */
    urlEncoded?: boolean;
    /**
     * Options for configuring the URL-encoded middleware.
     */
    urlEncodedOptions?: any;
    /**
     * Whether to use CORS middleware.
     */
    cors: boolean;
    /**
     * Options for configuring the CORS middleware.
     */
    corsOptions?: any;
    /**
     * Whether to use the session middleware.
     */
    session: boolean;
    /**
     * Options for configuring the session middleware.
     */
    sessionOptions?: any;
    /**
     * Whether to use the cookie parser middleware.
     */
    cookies: boolean;
    /**
     * Options for configuring the cookie parser middleware.
     */
    cookiesOptions?: any;
    /**
     * Whether to use compression middleware.
     */
    compression: boolean;
    /**
     * Options for configuring the compression middleware.
     */
    compressionOptions?: any;
    /**
     * Whether to use the timeout middleware.
     */
    timeout: boolean;
    /**
     * Options for configuring the timeout middleware.
     */
    timeoutOptions?: TimeoutOptions;
    /** Whether to use HTTP rate limiting. Disabled by default. */
    rateLimit?: boolean;
    /** Default rate limits applied to endpoints without decorator overrides. */
    rateLimitOptions?: RateLimitOptions;
    /**
     * Options for configuring the cache of the handlers. The cache is opt-in: only the handlers decorated with `@Cache()` are cached.
     */
    cacheOptions?: CacheOptions;
    /**
     * Whether to use the file upload (multipart/form-data) middleware. Disabled by default.
     */
    fileUpload?: boolean;
    /**
     * Options for configuring the file upload middleware.
     */
    fileUploadOptions?: FileUploadOptions;
    /**
     * Whether to use the versioning guard.
     */
    version: boolean;
    /**
     * Options for configuring the versioning guard.
     */
    versionOptions?: VersionOptions;
    /**
     * Whether to use the health check endpoints.
     */
    healthChecks?: boolean;
    /**
     * Whether to log HTTP requests.
     */
    logHttpRequests?: boolean;
    /**
     * Whether to log the status code and the path of the HTTP responses, once they are sent.
     */
    logHttpResponses?: boolean;
    /**
     * Whether to log HTTP errors.
     */
    logHttpErrors?: boolean;
    /**
     * Whether to log all errors.
     */
    logErrors?: boolean;
    /**
     * Whether the message of the unexpected errors is replaced by `Internal server error` in the responses, so internal details do not reach
     * the clients. The original errors are logged, unless `logErrors` is disabled. The errors created on purpose, such as `HttpError` and the validation errors, keep their
     * message. Defaults to true.
     */
    maskErrors?: boolean;
}
