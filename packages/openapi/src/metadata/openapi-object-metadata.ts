import { ClassType } from '@axisparkjs/common';

/** The values of an enum: a list of values, or a TypeScript enum, whose numeric reverse mappings are ignored. */
export type OpenApiEnumValues = readonly (string | number)[] | Record<string, string | number>;

/** The discriminator of a `oneOf` / `anyOf` composition: the property that tells which schema a value uses. */
export interface OpenApiDiscriminatorMetadata {
    /** The name of the property. */
    propertyName: string;
    /** The schema of each value of the property: a class, or a reference. */
    mapping?: Record<string, ClassType | string>;
}

export interface BaseOpenApiObjectMetadata {
    description?: string;
    /** Whether the property is required. It is documented in the `required` list of the object that contains the property. */
    required?: boolean;
    /** Whether the value can be `null`. It is documented as `type: [<type>, 'null']`, or as `anyOf` with a `null` schema for references. */
    nullable?: boolean;
    /** A title of the schema. */
    title?: string;
    /** Whether the value is only returned by the API, and never sent. */
    readOnly?: boolean;
    /** Whether the value is only sent to the API, and never returned. */
    writeOnly?: boolean;
    /** Whether the value is deprecated. */
    deprecated?: boolean;
    /**
     * The allowed values: a list, or a TypeScript enum such as `enum: Status`. Without `type` in `@OpenApiProperty()`, the type is
     * inferred from the values.
     */
    enum?: OpenApiEnumValues;
    /** The name of a reusable schema for the enum, written to `components.schemas` and referenced with `$ref`. */
    enumName?: string;
    /** The value must match exactly one of these schemas. */
    oneOf?: OpenApiObjectMetadata[];
    /** The value must match at least one of these schemas. */
    anyOf?: OpenApiObjectMetadata[];
    /** The value must match all these schemas. */
    allOf?: OpenApiObjectMetadata[];
    /** The discriminator of `oneOf` or `anyOf`. */
    discriminator?: OpenApiDiscriminatorMetadata;
}

export interface StringApiObjectMetadata extends BaseOpenApiObjectMetadata {
    type: 'string';
    example?: string;
    default?: string;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    /** The format of the value, for example `date`, `date-time`, `uuid`, `email`, `uri` or `binary`. */
    format?: string;
}

export interface NumberApiObjectMetadata extends BaseOpenApiObjectMetadata {
    type: 'number' | 'integer';
    example?: number;
    default?: number;
    minimum?: number;
    /**
     * The exclusive lower limit of the value. A `boolean` is the OpenAPI 3.0 form: `true` turns `minimum` into the exclusive limit.
     */
    exclusiveMinimum?: number | boolean;
    maximum?: number;
    /**
     * The exclusive upper limit of the value. A `boolean` is the OpenAPI 3.0 form: `true` turns `maximum` into the exclusive limit.
     */
    exclusiveMaximum?: number | boolean;
    /** The value must be a multiple of this number. */
    multipleOf?: number;
    /** The format of the value, for example `int32`, `int64`, `float` or `double`. */
    format?: string;
}

export interface BooleanApiObjectMetadata extends BaseOpenApiObjectMetadata {
    type: 'boolean';
    example?: boolean;
    default?: boolean;
}

export interface ClassApiObjectMetadata extends BaseOpenApiObjectMetadata {
    type: ClassType;
    example?: object;
}

/** A map, or record, with keys of type string: `additionalProperties` describes its values. */
export interface MapApiObjectMetadata extends BaseOpenApiObjectMetadata {
    type: 'object';
    /** The schema of the values, or `true` for any value. */
    additionalProperties?: OpenApiObjectMetadata | boolean;
    example?: object;
    minProperties?: number;
    maxProperties?: number;
}

export interface ArrayApiObjectMetadata extends BaseOpenApiObjectMetadata {
    type: 'array';
    items: OpenApiObjectMetadata[];
    example?: any[];
    default?: any[];
    minItems?: number;
    maxItems?: number;
    uniqueItems?: boolean;
}

export type OpenApiObjectMetadata =
    StringApiObjectMetadata | NumberApiObjectMetadata | BooleanApiObjectMetadata | ClassApiObjectMetadata | ArrayApiObjectMetadata | MapApiObjectMetadata;
