import { Injectable } from '@axisparkjs/di';
import { CacheDefinition, CacheResolver, ExecutionContext } from '@axisparkjs/engine';
import { GrpcContext } from '../../types';

const PRIVATE_METADATA = ['authorization', 'cookie'];

/**
 * Builds the cache key of the gRPC calls. Only unary methods are cached: the streaming methods are never cached. The key is the request
 * message as JSON, with the keys of its objects sorted recursively and the binary fields encoded in base64, so two equal requests share
 * the key whatever the order of their fields.
 *
 * The calls with `authorization` or `cookie` metadata are not cached, so the response of one user is never returned to another one. A
 * custom `key` in `@Cache()`, such as `(ctx) => ctx.data.userId`, replaces the message, and enables the cache of these calls explicitly.
 */
@Injectable()
export class GrpcCacheResolver implements CacheResolver {
    public resolve(context: ExecutionContext, definition: CacheDefinition): string | undefined {
        const { definition: method, request, metadata } = context as GrpcContext;
        if (method.requestStream || method.responseStream) return undefined;
        if (definition.key) return definition.key(context);
        if (PRIVATE_METADATA.some((name) => metadata.get(name).length > 0)) return undefined;
        return JSON.stringify(this.normalize(request ?? null));
    }

    private normalize(value: unknown): unknown {
        if (value instanceof Uint8Array) return Buffer.from(value).toString('base64');
        if (Array.isArray(value)) return value.map((item) => this.normalize(item));
        if (typeof value !== 'object' || value === null) return value;

        const sorted: Record<string, unknown> = {};
        for (const key of Object.keys(value).sort()) sorted[key] = this.normalize((value as Record<string, unknown>)[key]);
        return sorted;
    }
}
