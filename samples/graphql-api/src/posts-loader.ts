import { Injectable, ScopedContainer } from '@axisparkjs/di';
import { Post, posts, stats } from './users';

/**
 * A minimal DataLoader: the posts requested by the fields of one operation are loaded in one batch. The `dataloader` package works the
 * same way.
 */
export class PostsLoader {
    private pending?: Promise<Map<string, Post[]>>;
    private readonly keys = new Set<string>();

    public async load(userId: string): Promise<Post[]> {
        this.keys.add(userId);
        this.pending ??= new Promise((resolve) =>
            setImmediate(() => {
                stats.batches++;
                const byUser = new Map<string, Post[]>();
                for (const key of this.keys)
                    byUser.set(
                        key,
                        posts.filter((post) => post.userId === key)
                    );
                resolve(byUser);
            })
        );
        return (await this.pending).get(userId) ?? [];
    }
}

/**
 * Gives one loader to each GraphQL operation. Every field of an operation shares its scoped container, so it identifies the operation.
 */
@Injectable()
export class PostsLoaders {
    private readonly loaders = new WeakMap<ScopedContainer, PostsLoader>();

    public of(scopedContainer: ScopedContainer): PostsLoader {
        let loader = this.loaders.get(scopedContainer);
        if (!loader) {
            loader = new PostsLoader();
            this.loaders.set(scopedContainer, loader);
        }
        return loader;
    }
}
