import { ClassType, Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiEnumValues } from '../metadata/openapi-object-metadata';
import { OpenApiPropertyMetadata } from '../metadata/openapi-property-metadata';
import { OpenApiSchemaMetadata } from '../metadata/openapi-schema-metadata';

/** A primitive OpenAPI type. */
export type OpenApiPrimitiveType = 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';

/**
 * Infers the OpenAPI types that are not declared: the values and type of enums, the schema of the return type of a route, and the schema
 * classes that a class inherits from. It reads only the metadata of each class, never the one inherited from a parent class.
 */
export class OpenApiTypeInference {
    /**
     * Returns the values of an enum. For a TypeScript enum, the reverse mappings of its numeric members are ignored.
     * @param values A list of values or a TypeScript enum.
     * @returns The values of the enum.
     */
    enumValues(values: OpenApiEnumValues): (string | number)[] {
        if (Array.isArray(values)) return [...values];
        const record = values as Record<string, string | number>;
        return Object.keys(record)
            .filter((key) => typeof record[record[key]] !== 'number')
            .map((key) => record[key]);
    }

    /**
     * Returns the type of the values of an enum.
     * @param values The values of the enum.
     * @returns `integer` or `number` when every value is a number, `string` otherwise.
     */
    enumType(values: readonly (string | number)[]): 'string' | 'number' | 'integer' {
        if (values.length === 0 || values.some((value) => typeof value !== 'number')) return 'string';
        return values.every((value) => Number.isInteger(value)) ? 'integer' : 'number';
    }

    /**
     * Returns the type of the value that a method returns, from its `design:returntype` metadata. TypeScript only emits it for methods with
     * an explicit return type, and it emits `Promise` for asynchronous methods, which is not documented.
     * @param target The class of the method.
     * @param propertyKey The name of the method.
     * @returns The primitive type, the schema class, or `undefined` when the type cannot be documented.
     */
    returnType(target: ClassType, propertyKey: string | symbol): OpenApiPrimitiveType | ClassType | undefined {
        const type = Metadata.get<unknown>(MetadataKeys.DESIGN_RETURN_TYPE, target.prototype, propertyKey, false);
        switch (type) {
            case String:
            case Date:
                return 'string';
            case Number:
                return 'number';
            case Boolean:
                return 'boolean';
            case Array:
                return 'array';
            default:
                return typeof type === 'function' && this.isSchema(type as ClassType) ? (type as ClassType) : undefined;
        }
    }

    /**
     * Returns whether a class is documented: it has `@OpenApiSchema()` or `@OpenApiProperty()`, its own or inherited.
     * @param type The class.
     * @returns `true` for a schema class.
     */
    isSchema(type: ClassType): boolean {
        return Metadata.has(MetadataKeys.OPENAPI_SCHEMA, type) || Metadata.has(MetadataKeys.OPENAPI_PROPERTY, type);
    }

    /**
     * Returns the schema class that a class extends, if its direct parent class is a schema class.
     * @param schema The class.
     * @returns The parent schema class, or `undefined`.
     */
    parentSchema(schema: ClassType): ClassType | undefined {
        const parent = Object.getPrototypeOf(schema);
        if (typeof parent !== 'function' || parent === Function.prototype) return undefined;
        return this.ownSchemaMetadata(parent) || this.ownProperties(parent).length > 0 ? parent : undefined;
    }

    /**
     * Returns the `@OpenApiSchema()` metadata declared on a class, not on one of its parents.
     * @param schema The class.
     * @returns The metadata, or `undefined`.
     */
    ownSchemaMetadata(schema: ClassType): OpenApiSchemaMetadata | undefined {
        const metadata = Metadata.get<OpenApiSchemaMetadata>(MetadataKeys.OPENAPI_SCHEMA, schema);
        return metadata && (metadata.target === undefined || metadata.target === schema) ? metadata : undefined;
    }

    /**
     * Returns the properties declared on a class, not on one of its parents.
     * @param schema The class.
     * @returns The metadata of the properties.
     */
    ownProperties(schema: ClassType): OpenApiPropertyMetadata[] {
        const properties = Metadata.get<OpenApiPropertyMetadata[]>(MetadataKeys.OPENAPI_PROPERTY, schema) ?? [];
        return properties.filter((property) => property.target === undefined || property.target === schema);
    }

    /**
     * Returns the properties of a class and of every parent class. A property redeclared by a subclass replaces the inherited one.
     * @param schema The class.
     * @returns The metadata of the properties, the inherited ones first.
     */
    allProperties(schema: ClassType): OpenApiPropertyMetadata[] {
        const chain: ClassType[] = [];
        for (let current: any = schema; typeof current === 'function' && current !== Function.prototype; current = Object.getPrototypeOf(current)) {
            chain.unshift(current);
        }
        const properties = new Map<string | symbol, OpenApiPropertyMetadata>();
        for (const type of chain) for (const property of this.ownProperties(type)) properties.set(property.propertyKey, property);
        return [...properties.values()];
    }
}
