import { MetadataFromClassOrMethod } from '@axisparkjs/common';

/** The tags of a controller or a route, declared with `@OpenApiTags()`. */
export interface OpenApiTagsMetadata extends MetadataFromClassOrMethod {
    tags: string[];
}
