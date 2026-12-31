import { ClassType, Metadata, MetadataKeys } from '@axisparkjs/common';
import { NestedSchemaMetadata } from '../metadata';

/**
 * A decorator that declares the class of a nested property of a schema validated with `ValidateSchema()`, when TypeScript does not keep it
 * at runtime: the items of an array, a type such as `Address | null`, or a class with a circular reference. Use it with
 * `@ValidateNested()`. The class of a property such as `address: Address` is inferred, so it does not need this decorator.
 * @param type A function that returns the class of the object, or of each item of the array.
 * @returns A property decorator.
 *
 * @example
 * ```ts
 * class CreateOrder {
 *     @ValidateNested()
 *     @NestedSchema(() => OrderLine)
 *     lines!: OrderLine[];
 * }
 * ```
 */
export function NestedSchema(type: () => ClassType): PropertyDecorator {
    return (target, propertyKey) => {
        const metadata: NestedSchemaMetadata = { target: Metadata.normalizeTarget(target), propertyKey, type };
        Metadata.define(MetadataKeys.NESTED_SCHEMA, metadata, target, propertyKey);
    };
}
