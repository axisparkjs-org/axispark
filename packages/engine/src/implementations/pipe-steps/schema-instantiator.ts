import { ClassType, Metadata, MetadataKeys } from '@axisparkjs/common';
import { getMetadataStorage, ValidationTypes } from 'class-validator';
import { NestedSchemaMetadata } from '../../metadata';

const NON_SCHEMA_TYPES = new Set<unknown>([Object, Array, String, Number, Boolean, Symbol, BigInt, Function, Promise, Date]);

/**
 * Static class that converts plain objects to instances of their schema class, with the nested objects of the properties decorated with
 * `@ValidateNested()`, because `class-validator` only validates instances. The constructors do not run.
 */
export class SchemaInstantiatorStatic {
    /* The nested properties of each schema, so each validation does not read the metadata. */
    private readonly nested = new WeakMap<ClassType, Map<string, ClassType>>();

    /**
     * Tells whether a type read from the metadata is a class that can be used as a schema.
     * @param type The type.
     * @returns `false` for the types that TypeScript uses for primitives, interfaces, unions and arrays, and for `Date`.
     */
    public isSchema(type: unknown): type is ClassType {
        return typeof type === 'function' && !NON_SCHEMA_TYPES.has(type);
    }

    /**
     * Converts an object to an instance of a schema. The object is not changed.
     * @param schema The class.
     * @param value The object. An instance of the class is returned as it is.
     * @returns The instance.
     */
    public instantiate(schema: ClassType, value: object): object {
        if (value instanceof schema) return value;

        const instance: Record<string, unknown> = Object.assign(Object.create(schema.prototype), value);
        for (const [property, type] of this.nestedOf(schema)) {
            if (Object.hasOwn(instance, property)) instance[property] = this.convert(type, instance[property]);
        }
        return instance;
    }

    /* The values that are not objects are kept, so the validation reports them. */
    private convert(type: ClassType, value: unknown): unknown {
        if (Array.isArray(value)) return value.map((item) => this.convert(type, item));
        return typeof value === 'object' && value !== null ? this.instantiate(type, value) : value;
    }

    private nestedOf(schema: ClassType): Map<string, ClassType> {
        let nested = this.nested.get(schema);
        if (!nested) {
            nested = new Map();
            for (const { type, propertyName } of getMetadataStorage().getTargetValidationMetadatas(schema, '', true, false)) {
                if (type !== ValidationTypes.NESTED_VALIDATION) continue;

                const nestedType = this.typeOf(schema, propertyName);
                if (nestedType) nested.set(propertyName, nestedType);
            }
            this.nested.set(schema, nested);
        }
        return nested;
    }

    private typeOf(schema: ClassType, propertyName: string): ClassType | undefined {
        const declared = Metadata.get<NestedSchemaMetadata>(MetadataKeys.NESTED_SCHEMA, schema, propertyName);
        const type = declared ? declared.type() : Metadata.get<unknown>(MetadataKeys.DESIGN_TYPE, schema.prototype, propertyName, false);
        return this.isSchema(type) ? type : undefined;
    }
}

/**
 * Converts plain objects to instances of their schema class, with their nested objects.
 */
export const SchemaInstantiator = new SchemaInstantiatorStatic();
