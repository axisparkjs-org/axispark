import { MetadataFromClass } from '@axisparkjs/common';

/**
 * The metadata stored by `@GraphQLResolver()` on a class.
 */
export interface GraphQLResolverMetadata extends MetadataFromClass {
    /** The object type of the `@ResolveField()` methods of the class. */
    type?: string;
}
