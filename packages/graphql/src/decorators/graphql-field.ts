import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { GraphQLFieldMetadata } from '../metadata';
import { GraphQLFieldKind } from '../types';

/**
 * A method decorator that binds a method to a field of the schema. `@Query()`, `@Mutation()`, `@Subscription()` and `@ResolveField()` use it.
 * @param kind The kind of the field.
 * @param name The name of the field. Defaults to the method name.
 * @returns A method decorator.
 */
export function GraphQLField(kind: GraphQLFieldKind, name?: string): MethodDecorator {
    return (target, propertyKey) => {
        const fields = Metadata.get<GraphQLFieldMetadata[]>(MetadataKeys.GRAPHQL_FIELD, target) ?? [];
        const metadata: GraphQLFieldMetadata = { target: Metadata.normalizeTarget(target), propertyKey, kind, name: name ?? String(propertyKey) };
        fields.push(metadata);

        Metadata.define(MetadataKeys.GRAPHQL_FIELD, fields, target);
        Metadata.define(MetadataKeys.GRAPHQL_FIELD, metadata, target, propertyKey);
    };
}
