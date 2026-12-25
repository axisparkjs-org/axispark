import { ClassType } from '@axisparkjs/common';

/** A primitive type of a payload. */
export type AsyncApiPrimitive = 'string' | 'number' | 'integer' | 'boolean' | 'object';

/**
 * The type of the payload of a message: a schema class (with the `@OpenApiSchema()` and `@OpenApiProperty()` decorators of
 * `@axisparkjs/openapi`), a primitive type, or an array of one of them written as a one-item array: `[Todo]`.
 */
export type AsyncApiPayload = ClassType | AsyncApiPrimitive | [ClassType | AsyncApiPrimitive];
