import { ClassType } from '@axisparkjs/common';
import { getMetadataStorage, ValidationTypes } from 'class-validator';

/** The constraints that the `class-validator` decorators of a class declare, by property. */
export interface OpenApiValidatorSchema {
    /** The JSON Schema keywords of each validated property. */
    properties: Record<string, Record<string, unknown>>;
    /** The validated properties without `@IsOptional()`, which `ValidateSchema` rejects when they are missing. */
    required: string[];
}

/* The JSON Schema keywords of each class-validator decorator, from its constraints. */
const CONSTRAINTS: Record<string, (constraints: any[]) => Record<string, unknown>> = {
    isString: () => ({ type: 'string' }),
    isNumber: () => ({ type: 'number' }),
    isInt: () => ({ type: 'integer' }),
    isBoolean: () => ({ type: 'boolean' }),
    isArray: () => ({ type: 'array' }),
    isDate: () => ({ type: 'string', format: 'date-time' }),
    isDateString: () => ({ type: 'string', format: 'date-time' }),
    isIso8601: () => ({ type: 'string', format: 'date-time' }),
    isEmail: () => ({ type: 'string', format: 'email' }),
    isUrl: () => ({ type: 'string', format: 'uri' }),
    isUuid: () => ({ type: 'string', format: 'uuid' }),
    isIp: ([version]) => ({ type: 'string', format: String(version) === '6' ? 'ipv6' : 'ipv4' }),
    isEnum: ([, values]) => ({ enum: [...values] }),
    isIn: ([values]) => ({ enum: [...values] }),
    min: ([value]) => ({ minimum: value }),
    max: ([value]) => ({ maximum: value }),
    isPositive: () => ({ exclusiveMinimum: 0 }),
    isNegative: () => ({ exclusiveMaximum: 0 }),
    minLength: ([value]) => ({ minLength: value }),
    maxLength: ([value]) => ({ maxLength: value }),
    isLength: ([min, max]) => ({ minLength: min, maxLength: max }),
    isNotEmpty: () => ({ minLength: 1 }),
    matches: ([pattern]) => ({ pattern: pattern instanceof RegExp ? pattern.source : String(pattern) }),
    arrayMinSize: ([value]) => ({ minItems: value }),
    arrayMaxSize: ([value]) => ({ maxItems: value }),
    arrayUnique: () => ({ uniqueItems: true })
};

/**
 * Reads the `class-validator` decorators of a schema class, the ones that `ValidateSchema` enforces, and turns them into the schema of its
 * properties, so the constraints of a body are declared once. The decorators without a JSON Schema equivalent are ignored, and those of
 * validation groups too, because the document does not know the group of a request.
 */
export class OpenApiValidatorSchemaGenerator {
    /**
     * Generates the constraints of the properties of a class.
     * @param schema The class with the `class-validator` decorators.
     * @returns The keywords of each property and the required properties.
     */
    public generate(schema: ClassType): OpenApiValidatorSchema {
        const metadatas = getMetadataStorage().getTargetValidationMetadatas(schema, '', true, false);
        const properties: Record<string, Record<string, unknown>> = {};
        const optional = new Set<string>();

        for (const metadata of metadatas) {
            if (metadata.groups?.length) continue;
            const property = metadata.propertyName;
            properties[property] ??= {};
            if (metadata.type === ValidationTypes.CONDITIONAL_VALIDATION) {
                optional.add(property);
                continue;
            }
            const toSchema = metadata.name ? CONSTRAINTS[metadata.name] : undefined;
            if (toSchema) this.assign(properties[property], toSchema(metadata.constraints ?? []), metadata.each);
        }

        return { properties, required: Object.keys(properties).filter((property) => !optional.has(property)) };
    }

    // With `{ each: true }` the constraint applies to the items of an array.
    private assign(property: Record<string, unknown>, keywords: Record<string, unknown>, each?: boolean): void {
        if (!each) {
            Object.assign(property, keywords);
            return;
        }
        property.type = 'array';
        property.items = { ...(property.items as object), ...keywords };
    }
}
