import { ClassType } from '@axisparkjs/common';
import { ParameterDefinition } from '@axisparkjs/engine';
import { OpenApiPipeSchemaGenerator } from './openapi-pipe-schema-generator';
import { OpenApiValidatorSchemaGenerator } from './openapi-validator-schema-generator';

/** A parameter of an operation, as the document generator creates it. */
export interface OpenApiGeneratedParameter {
    name: string;
    in: string;
    schema: Record<string, unknown>;
    required?: boolean;
    [key: string]: unknown;
}

/**
 * Adds to the document the constraints that are validated at runtime, so they are declared once: the pipe steps of the parameters
 * (`ParseInt`, `ParseUuid`, `ParseEnum`, `Default`...) and the `class-validator` decorators of the schemas that `ValidateSchema` enforces.
 * The values written with the `@OpenApi*` decorators win over the inferred ones, except `integer`, which refines a documented `number`.
 */
export class OpenApiConstraintsGenerator {
    private readonly pipeSchemaGenerator = new OpenApiPipeSchemaGenerator();
    private readonly validatorSchemaGenerator = new OpenApiValidatorSchemaGenerator();

    /**
     * Creates the generator.
     * @param enabled Whether the constraints are inferred. When `false`, the parameters and schemas are returned unchanged.
     */
    constructor(private readonly enabled = true) {}

    /**
     * Adds the constraints of the pipe steps of a parameter to its schema, and marks it as required when the pipe rejects a missing value.
     * @param parameter The parameter of the handler.
     * @param generated The parameter generated from the decorators and the reflected type.
     * @returns The parameter with the constraints.
     */
    public parameter(parameter: ParameterDefinition, generated: OpenApiGeneratedParameter): OpenApiGeneratedParameter {
        if (!this.enabled) return generated;
        const { schema, required } = this.pipeSchemaGenerator.generate(parameter);
        return {
            ...generated,
            schema: this.compact({ ...generated.schema, ...schema }),
            required: generated.required || required || undefined
        };
    }

    /**
     * Tells whether the request body is required: `ValidateSchema` and the parsing steps reject a missing body.
     * @param parameter The body parameter of the handler.
     * @returns `true` when the body is required, `undefined` otherwise.
     */
    public bodyRequired(parameter: ParameterDefinition): true | undefined {
        if (!this.enabled) return undefined;
        const { required, validated } = this.pipeSchemaGenerator.generate(parameter);
        return required || validated || undefined;
    }

    /**
     * Adds the constraints of the `class-validator` decorators of a class to its schema: the properties, their keywords and the required list.
     * @param schemaClass The class of the schema.
     * @param generated The schema generated from the `@OpenApi*` decorators.
     * @returns The schema with the constraints.
     */
    public schema(schemaClass: ClassType, generated: Record<string, any>): Record<string, any> {
        if (!this.enabled) return generated;
        const validator = this.validatorSchemaGenerator.generate(schemaClass);
        if (Object.keys(validator.properties).length === 0) return generated;

        const documented: Record<string, Record<string, unknown>> = generated.properties ?? {};
        const properties: Record<string, Record<string, unknown>> = { ...documented };
        for (const [name, keywords] of Object.entries(validator.properties)) {
            const own = this.compact(documented[name] ?? {});
            // A `$ref` documents an object, so the keywords of the validator do not apply to it.
            if (own.$ref) continue;
            const merged = { ...keywords, ...own };
            if (own.type === 'number' && keywords.type === 'integer') merged.type = 'integer';
            properties[name] = merged;
        }
        const required = [...new Set([...(generated.required ?? []), ...validator.required])];

        return { ...generated, properties, required: required.length > 0 ? required : undefined };
    }

    private compact(object: Record<string, unknown>): Record<string, unknown> {
        return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
    }
}
