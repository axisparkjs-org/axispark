import { Injectable } from '@axisparkjs/di';
import { CacheDefinition, CacheResolver, ExecutionContext } from '@axisparkjs/engine';
import { GraphQLContext, GraphQLOperationRequest } from '../../types';

const PRIVATE_HEADERS = ['authorization', 'cookie'];

/**
 * Builds the cache key of the GraphQL fields. Only queries are cached, by their arguments as JSON with the keys of their objects sorted
 * recursively.
 *
 * The operations with credentials are not cached, so the value of one user is never returned to another one: the ones with an
 * `Authorization` or `Cookie` header, and the ones of a WebSocket connection with `connectionParams`.
 *
 * A custom `key` in `@Cache()`, such as `(ctx) => ctx.data.userId`, replaces the arguments, and enables the cache of the operations with
 * credentials, the mutations and the `@ResolveField()` methods explicitly. Subscriptions are never cached.
 */
@Injectable()
export class GraphQLCacheResolver implements CacheResolver {
    public resolve(context: ExecutionContext, definition: CacheDefinition): string | undefined {
        const { definition: field, args, request } = context as GraphQLContext;
        if (field.kind === 'subscription') return undefined;
        if (definition.key) return definition.key(context);
        if (field.kind !== 'query' || this.hasCredentials(request)) return undefined;
        return JSON.stringify(this.sort(args ?? {}));
    }

    private hasCredentials({ headers, connectionParams }: GraphQLOperationRequest): boolean {
        // The names of the connection parameters are chosen by the application, so any of them can be a credential.
        return PRIVATE_HEADERS.some((header) => Boolean(headers[header]?.length)) || Object.keys(connectionParams ?? {}).length > 0;
    }

    private sort(value: unknown): unknown {
        if (Array.isArray(value)) return value.map((item) => this.sort(item));
        if (typeof value !== 'object' || value === null) return value;

        const sorted: Record<string, unknown> = {};
        for (const key of Object.keys(value).sort()) sorted[key] = this.sort((value as Record<string, unknown>)[key]);
        return sorted;
    }
}
