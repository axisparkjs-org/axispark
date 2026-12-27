import { MetadataFromMethod } from '@axisparkjs/common';
import { GraphQLFieldKind } from '../types/graphql-field-kind';

/**
 * The metadata stored by `@Query()`, `@Mutation()`, `@Subscription()` and `@ResolveField()` on a method and in the list of its class.
 */
export interface GraphQLFieldMetadata extends MetadataFromMethod {
    /** The kind of the field. The parent type of the root fields is read from the schema, and the one of the other fields from `@GraphQLResolver()`. */
    kind: GraphQLFieldKind;
    /** The name of the field. */
    name: string;
}
