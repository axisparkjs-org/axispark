import { ClassType, MetadataFromProperty } from '@axisparkjs/common';

/** Class of a nested object, or of the items of an array, declared with `@NestedSchema()`. */
export interface NestedSchemaMetadata extends MetadataFromProperty {
    /** Returns the class. It is a function so the class can be declared later in the file, or in a file with a circular import. */
    type: () => ClassType;
}
