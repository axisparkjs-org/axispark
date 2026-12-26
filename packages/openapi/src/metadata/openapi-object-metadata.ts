import { ClassType } from '@axisparkjs/common';

export interface BaseOpenApiObjectMetadata {
    description?: string;
    /** Whether the property is required. It is documented in the `required` list of the object that contains the property. */
    required?: boolean;
    /** Whether the value can be `null`. It is documented as `type: [<type>, 'null']`, or as `anyOf` with a `null` schema for references. */
    nullable?: boolean;
}

export interface StringApiObjectMetadata extends BaseOpenApiObjectMetadata {
    type: 'string';
    example?: string;
    default?: string;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    format?: string;
    enum?: string[];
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
    StringApiObjectMetadata | NumberApiObjectMetadata | BooleanApiObjectMetadata | ClassApiObjectMetadata | ArrayApiObjectMetadata;
