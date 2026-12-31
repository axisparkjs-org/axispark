import { Injectable } from '@axisparkjs/di';
import { CacheDefinition, CacheResolver, ExecutionContext } from '@axisparkjs/engine';
import { GraphQLContext } from '../../types';

/**
 * Builds the cache key of the GraphQL fields. Only queries are cached, by their arguments as JSON with the keys of their objects sorted
 * recursively. A custom `key` in `@Cache()` replaces it, and enables the cache of mutations and `@ResolveField()` methods explicitly.
 * Subscriptions are never cached.
 */
@Injectable()
export class GraphQLCacheResolver implements CacheResolver {
    public resolve(context: ExecutionContext, definition: CacheDefinition): string | undefined {
        const { definition: field, args } = context as GraphQLContext;
        if (field.kind === 'subscription') return undefined;
        if (definition.key) return definition.key(context);
        if (field.kind !== 'query') return undefined;
        return JSON.stringify(this.sort(args ?? {}));
    }

    private sort(value: unknown): unknown {
        if (Array.isArray(value)) return value.map((item) => this.sort(item));
        if (typeof value !== 'object' || value === null) return value;

        const sorted: Record<string, unknown> = {};
        for (const key of Object.keys(value).sort()) sorted[key] = this.sort((value as Record<string, unknown>)[key]);
        return sorted;
    }
}
