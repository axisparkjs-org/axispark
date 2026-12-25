import { ClassType, Metadata, MetadataKeys } from '@axisparkjs/common';
import {
    DefaultPipeStep,
    MaxLengthPipeStep,
    MaxPipeStep,
    MinLengthPipeStep,
    MinPipeStep,
    NotEmptyPipeStep,
    OptionalPipeStep,
    ParameterDefinition,
    ParseArrayPipeStep,
    ParseBooleanPipeStep,
    ParseDatePipeStep,
    ParseEnumPipeStep,
    ParseFloatPipeStep,
    ParseIntPipeStep,
    ParseUuidPipeStep,
    PipeMetadata,
    PipeScope,
    PipeStep,
    PipeStepConfig,
    RangePipeStep,
    RegexPipeStep,
    ValidateSchemaPipeStep
} from '@axisparkjs/engine';

/** A pipe step as the `Pipe` decorator stores it: the class, or the class with its configuration. */
type PipeStepReference = ClassType<PipeStep> | { pipeStep: ClassType<PipeStep>; PipeStepConfig: PipeStepConfig };

/** The schema of a parameter that its pipe steps declare, and whether the pipe rejects a missing value. */
export interface OpenApiPipeSchema {
    /** The JSON Schema keywords of the steps: `type`, `format`, `enum`, `minimum`, `default`, `items`... */
    schema: Record<string, unknown>;
    /** `true` when a step rejects a missing value before an `Optional` or `Default` step, `false` when one of them comes first, `undefined` without steps that decide it. */
    required?: boolean;
    /** Whether the pipe validates the parameter against its class with `ValidateSchema`. */
    validated: boolean;
}

/* The steps that throw when the value is missing, so the parameter is required unless an `Optional` or `Default` step runs before them. */
const REJECTS_MISSING = new Set<ClassType<PipeStep>>([
    ParseIntPipeStep,
    ParseFloatPipeStep,
    ParseBooleanPipeStep,
    ParseDatePipeStep,
    ParseUuidPipeStep,
    ParseEnumPipeStep,
    ParseArrayPipeStep,
    NotEmptyPipeStep,
    ValidateSchemaPipeStep
]);

/**
 * Reads the pipe steps of a parameter (the class, method and parameter pipes, in the order of the engine) and turns them into the schema
 * that they enforce, so a constraint declared once in a pipe is validated at runtime and documented. The steps without a schema
 * equivalent (`Trim`, `LowerCase`, custom steps...) are ignored.
 */
export class OpenApiPipeSchemaGenerator {
    /**
     * Generates the schema of a parameter from its pipe steps.
     * @param parameter The parameter of the handler.
     * @returns The schema keywords and whether the parameter is required.
     */
    public generate(parameter: ParameterDefinition): OpenApiPipeSchema {
        const result: OpenApiPipeSchema = { schema: {}, validated: false };
        for (const step of this.steps(parameter)) {
            const { pipeStep, config } = this.normalize(step);
            if (result.required === undefined) {
                if (pipeStep === OptionalPipeStep || pipeStep === DefaultPipeStep) result.required = false;
                else if (REJECTS_MISSING.has(pipeStep)) result.required = true;
            }
            if (pipeStep === ValidateSchemaPipeStep) result.validated = true;
            Object.assign(result.schema, this.stepSchema(pipeStep, config));
        }
        return result;
    }

    private steps(parameter: ParameterDefinition): PipeStepReference[] {
        const { target, propertyKey, parameterIndex } = parameter;
        const classPipes = Metadata.get<PipeMetadata[]>(MetadataKeys.PIPE, target) ?? [];
        const handlerPipes = Metadata.get<PipeMetadata[]>(MetadataKeys.PIPE, target, propertyKey) ?? [];
        const pipes = [
            ...classPipes,
            ...handlerPipes.filter((pipe) => pipe.pipeScope === PipeScope.Method),
            ...handlerPipes.filter((pipe) => pipe.pipeScope === PipeScope.Parameter && pipe.parameterIndex === parameterIndex)
        ];
        return pipes.flatMap((pipe) => pipe.steps);
    }

    private normalize(step: PipeStepReference): { pipeStep: ClassType<PipeStep>; config: Record<string, any> } {
        return 'pipeStep' in step ? { pipeStep: step.pipeStep, config: step.PipeStepConfig ?? {} } : { pipeStep: step, config: {} };
    }

    private stepSchema(pipeStep: ClassType<PipeStep>, config: Record<string, any>): Record<string, unknown> {
        switch (pipeStep) {
            case ParseIntPipeStep:
                return { type: 'integer' };
            case ParseFloatPipeStep:
                return { type: 'number' };
            case ParseBooleanPipeStep:
                return { type: 'boolean' };
            case ParseDatePipeStep:
                return { type: 'string', format: config.dateOnly ? 'date' : 'date-time' };
            case ParseUuidPipeStep:
                return { type: 'string', format: 'uuid' };
            case ParseEnumPipeStep:
                return { type: this.enumType(config.values), enum: [...config.values] };
            case ParseArrayPipeStep:
                return this.arraySchema(config);
            case MinPipeStep:
                return { minimum: config.value };
            case MaxPipeStep:
                return { maximum: config.value };
            case RangePipeStep:
                return { minimum: config.min, maximum: config.max };
            case MinLengthPipeStep:
                return { minLength: config.value };
            case MaxLengthPipeStep:
                return { maxLength: config.value };
            case NotEmptyPipeStep:
                return { minLength: 1 };
            case RegexPipeStep:
                return { pattern: (config.pattern as RegExp).source };
            case DefaultPipeStep:
                return config.value === undefined ? {} : { default: config.value };
            default:
                return {};
        }
    }

    private arraySchema(config: Record<string, any>): Record<string, unknown> {
        const items = config.items ? this.stepSchema(this.normalize(config.items).pipeStep, this.normalize(config.items).config) : {};
        return {
            type: 'array',
            items: Object.keys(items).length > 0 ? items : { type: 'string' },
            minItems: config.minItems,
            maxItems: config.maxItems,
            uniqueItems: config.unique || undefined
        };
    }

    private enumType(values: (string | number)[]): string | string[] {
        const types = [...new Set(values.map((value) => (typeof value === 'number' ? 'number' : 'string')))];
        return types.length === 1 ? types[0] : types;
    }
}
