import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { Constructable } from '@axisparkjs/di';
import { GraphQLResolverMetadata } from '../metadata';

/**
 * A class decorator that marks a class as a resolver of the fields of the schema. The class is resolved through the dependency injection
 * container.
 * @param type The object type of the `@ResolveField()` methods of the class, such as `User`. Only required when the class has them.
 * @returns A class decorator.
 */
export function GraphQLResolver(type?: string): ClassDecorator {
    return (target) => {
        const metadata: GraphQLResolverMetadata = { target: Metadata.normalizeTarget(target), type };
        Constructable(MetadataKeys.INJECTABLE)(target);
        Metadata.define(MetadataKeys.GRAPHQL_RESOLVER, metadata, target);
    };
}
