import { Cache, Pipe, RateLimit, Signal, Timeout, Use, ValidateSchema } from '@axisparkjs/engine';
import { Args, GraphQLContext, GraphQLNotFoundError, GraphQLResolver, Mutation, Parent, Query, ResolveField, Subscription } from '@axisparkjs/graphql';
import { UnauthorizedError } from '@axisparkjs/http';
import { setTimeout } from 'node:timers/promises';
import { GraphQLAuthGuard } from './auth-guard';
import { CreateUserInput } from './create-user-input';
import { PostsLoaders } from './posts-loader';
import { Post, stats, User, users } from './users';

@GraphQLResolver()
export class UserResolver {
    @Query()
    user(@Args('id') id: string) {
        const user = users.find((candidate) => candidate.id === id);
        if (!user) throw new GraphQLNotFoundError(`User ${id} not found`);
        return user;
    }

    @Query()
    users() {
        return users;
    }

    @Query()
    @Use(GraphQLAuthGuard)
    me() {
        return users[0];
    }

    @Mutation()
    createUser(@Args('input') @Pipe(ValidateSchema()) input: CreateUserInput) {
        const user = { id: String(users.length + 1), name: input.name };
        users.push(user);
        return user;
    }

    @Query()
    @Timeout(50)
    async slow(@Signal() signal: AbortSignal) {
        await setTimeout(1000, undefined, { signal });
        return 'too late';
    }

    @Query()
    fail(): string {
        throw new Error('Database password leaked');
    }

    @Query()
    @RateLimit({ limit: 2, ttl: 60_000 })
    limited() {
        return 'ok';
    }

    // The operations with credentials are not cached without a custom key, so each user receives their own value.
    @Query()
    @Cache({ ttl: 60_000 })
    currentUser(@GraphQLContext() { request }: GraphQLContext) {
        return `user ${request.headers.authorization ?? request.connectionParams?.['token'] ?? 'anonymous'}`;
    }

    // A custom key caches the value of each user, and `undefined` does not cache the anonymous ones.
    @Query()
    @Cache({ ttl: 60_000, key: (context) => (context as GraphQLContext).request.headers.authorization as string | undefined })
    lastAccess(@GraphQLContext() { request }: GraphQLContext) {
        return `${request.headers.authorization ?? 'anonymous'} at ${performance.now()}`;
    }

    @Query()
    wasCancelled() {
        return stats.cancelled;
    }

    @Query()
    batches() {
        return stats.batches;
    }

    @Query('unauthorized')
    unauthorizedField(): string {
        throw new UnauthorizedError('Not here');
    }

    @Subscription()
    async *countdown(@Args('from') from: number) {
        for (let value = from; value >= 0; value--) {
            yield value;
            await setTimeout(10);
        }
    }

    @Subscription()
    @Use(GraphQLAuthGuard)
    async *ticks(@Signal() signal: AbortSignal) {
        stats.cancelled = false;
        signal.addEventListener('abort', () => (stats.cancelled = true), { once: true });
        for (let tick = 1; !signal.aborted; tick++) {
            yield tick;
            await setTimeout(20);
        }
    }
}

@GraphQLResolver('User')
export class UserFieldsResolver {
    constructor(private readonly postsLoaders: PostsLoaders) {}

    @ResolveField()
    posts(@Parent() user: User, @GraphQLContext() context: GraphQLContext) {
        return this.postsLoaders.of(context.scopedContainer).load(user.id);
    }
}

@GraphQLResolver('Post')
export class PostFieldsResolver {
    @ResolveField()
    author(@Parent() post: Post) {
        return users.find((user) => user.id === post.userId);
    }
}
