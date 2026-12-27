import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { GraphQLFieldMetadata, GraphQLResolverMetadata } from '../metadata';
import { GraphQLResolver } from './graphql-resolver';
import { Mutation } from './mutation';
import { Query } from './query';
import { ResolveField } from './resolve-field';
import { Subscription } from './subscription';

@GraphQLResolver('User')
class UserResolver {
    @Query()
    user() {}

    @Mutation('rename')
    renameUser() {}

    @Subscription()
    events() {}

    @ResolveField('friends')
    friendsOf() {}
}

describe('GraphQL decorators', () => {
    it('stores the type of the resolver and marks it as injectable', () => {
        expect(Metadata.get<GraphQLResolverMetadata>(MetadataKeys.GRAPHQL_RESOLVER, UserResolver)).toEqual({ target: UserResolver, type: 'User' });
        expect(Metadata.get(MetadataKeys.INJECTABLE, UserResolver)).toBeDefined();
    });

    it('stores the fields in the class and in each method', () => {
        const fields = Metadata.get<GraphQLFieldMetadata[]>(MetadataKeys.GRAPHQL_FIELD, UserResolver.prototype);

        expect(fields?.map(({ kind, name, propertyKey }) => [kind, name, propertyKey])).toEqual([
            ['query', 'user', 'user'],
            ['mutation', 'rename', 'renameUser'],
            ['subscription', 'events', 'events'],
            ['field', 'friends', 'friendsOf']
        ]);
        expect(Metadata.get<GraphQLFieldMetadata>(MetadataKeys.GRAPHQL_FIELD, UserResolver.prototype, 'renameUser')).toEqual(
            expect.objectContaining({ kind: 'mutation', name: 'rename', target: UserResolver })
        );
    });

    it('stores a resolver without type', () => {
        @GraphQLResolver()
        class RootResolver {}

        expect(Metadata.get<GraphQLResolverMetadata>(MetadataKeys.GRAPHQL_RESOLVER, RootResolver)).toEqual({ target: RootResolver, type: undefined });
    });
});
