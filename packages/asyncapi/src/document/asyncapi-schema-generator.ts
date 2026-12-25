import { ClassType, Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiObjectMetadata, OpenApiPropertyMetadata, OpenApiSchemaMetadata } from '@axisparkjs/openapi';
import { AsyncApiPayload, AsyncApiPrimitive } from '../types/asyncapi-payload';

type JsonSchema = Record<string, unknown>;

/* The keys of the property metadata that are not JSON Schema keywords. */
const METADATA_KEYS = new Set(['target', 'propertyKey', 'name', 'required', 'nullable', 'type', 'items']);

/**
 * Generates the JSON Schemas of the payloads from the `@OpenApiSchema()` and `@OpenApiProperty()` decorators of `@axisparkjs/openapi`,
 * so the same classes describe the HTTP bodies and the messages. The schema classes are referenced from `components.schemas`, which
 * collects every class used by the payloads and by their properties.
 */
export class AsyncApiSchemaGenerator {
    private readonly pending = new Set<ClassType>();
    private readonly generated = new Map<string, JsonSchema>();

    /**
     * Returns the schema of a payload: a reference for a schema class, or an inline schema for a primitive or an array.
     * @param payload The type of the payload, or a reflected type such as `String` or `Date`.
     * @returns The JSON Schema.
     */
    public payload(payload: AsyncApiPayload | ClassType): JsonSchema {
        if (Array.isArray(payload)) return { type: 'array', items: this.payload(payload[0]) };
        if (typeof payload === 'string') return { type: payload };
        const reflected = this.reflected(payload);
        if (reflected) return reflected;
        this.pending.add(payload);
        return { $ref: `#/components/schemas/${this.name(payload)}` };
    }

    /**
     * Generates the schemas of the classes referenced so far, and of the classes that their properties reference.
     * @returns The schemas by name, or `undefined` when there are none.
     */
    public schemas(): Record<string, JsonSchema> | undefined {
        while (this.pending.size > 0) {
            const [schema] = this.pending;
            this.pending.delete(schema);
            const name = this.name(schema);
            if (!this.generated.has(name)) this.generated.set(name, this.schema(schema));
        }
        return this.generated.size > 0 ? Object.fromEntries(this.generated) : undefined;
    }

    private schema(schema: ClassType): JsonSchema {
        const schemaMetadata = Metadata.get<OpenApiSchemaMetadata>(MetadataKeys.OPENAPI_SCHEMA, schema);
        const properties = Metadata.get<OpenApiPropertyMetadata[]>(MetadataKeys.OPENAPI_PROPERTY, schema) ?? [];
        const required = properties.filter((property) => property.required).map((property) => this.propertyName(property));

        return this.compact({
            type: 'object',
            description: schemaMetadata?.description,
            [Array.isArray(schemaMetadata?.example) ? 'examples' : 'example']: schemaMetadata?.example,
            properties:
                properties.length > 0 ? Object.fromEntries(properties.map((property) => [this.propertyName(property), this.object(property)])) : undefined,
            required: required.length > 0 ? required : undefined
        });
    }

    private object(metadata: OpenApiObjectMetadata): JsonSchema {
        const keywords = Object.fromEntries(Object.entries(metadata).filter(([key, value]) => !METADATA_KEYS.has(key) && value !== undefined));
        if (typeof metadata.type === 'function') return this.payload(metadata.type);

        const schema: JsonSchema = { type: metadata.nullable ? [metadata.type, 'null'] : metadata.type, ...keywords };
        this.convertExclusiveBounds(schema);
        if (metadata.type === 'array' && metadata.items?.length) {
            schema.items = metadata.items.length === 1 ? this.object(metadata.items[0]) : { oneOf: metadata.items.map((item) => this.object(item)) };
        }
        return schema;
    }

    // The metadata uses the boolean bounds of OpenAPI 3.0, and JSON Schema the numeric ones.
    private convertExclusiveBounds(schema: JsonSchema): void {
        for (const [exclusive, bound] of [
            ['exclusiveMinimum', 'minimum'],
            ['exclusiveMaximum', 'maximum']
        ]) {
            if (typeof schema[exclusive] !== 'boolean') continue;
            if (schema[exclusive] && schema[bound] !== undefined) {
                schema[exclusive] = schema[bound];
                delete schema[bound];
            } else {
                delete schema[exclusive];
            }
        }
    }

    // The types that TypeScript reflects for the primitives.
    private reflected(type: ClassType): JsonSchema | undefined {
        const primitives = new Map<unknown, AsyncApiPrimitive | 'array'>([
            [String, 'string'],
            [Number, 'number'],
            [Boolean, 'boolean'],
            [Object, 'object'],
            [Array, 'array']
        ]);
        if (type === Date) return { type: 'string', format: 'date-time' };
        const primitive = primitives.get(type);
        return primitive ? { type: primitive } : undefined;
    }

    private name(schema: ClassType): string {
        return Metadata.get<OpenApiSchemaMetadata>(MetadataKeys.OPENAPI_SCHEMA, schema)?.name ?? schema.name;
    }

    private propertyName(property: OpenApiPropertyMetadata): string {
        return property.name ?? property.propertyKey.toString();
    }

    private compact(object: JsonSchema): JsonSchema {
        return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
    }
}
