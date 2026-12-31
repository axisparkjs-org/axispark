import { PipeStep, PipeStepConfig, PipeStepValidationError } from '../../pipe';
import { Injectable } from '@axisparkjs/di';
import { ParameterDefinition } from '../../parameter';
import { PipeValueChecker } from './pipe-value-checker';

export interface MaxLengthPipeStepConfig extends PipeStepConfig {
    value: number;
}

@Injectable()
export class MaxLengthPipeStep implements PipeStep<string, string> {
    execute(parameter: ParameterDefinition, config: MaxLengthPipeStepConfig): any {
        if (PipeValueChecker.length(parameter) > config.value) {
            throw new PipeStepValidationError(parameter, `Length must not exceed ${config.value}.`);
        }

        return parameter.value;
    }
}

/**
 * A decorator for applying the `MaxLengthPipeStep` to a method parameter. It uses the `Pipe` decorator to define a pipe step that validates the length of the parameter value against the specified maximum length. If the length exceeds the defined maximum, a `PipeStepValidationError` is thrown. This allows the decorated method parameter to enforce length constraints on string values, ensuring that they do not exceed the specified limit. A missing value, or one that is not a string or an array, is rejected too.
 * @param value The maximum length allowed for the parameter value.
 * @returns A pipe decorator that applies the `MaxLengthPipeStep` with the specified maximum length.
 */
export const MaxLength = (value: number) => {
    return {
        pipeStep: MaxLengthPipeStep,
        PipeStepConfig: { value } as MaxLengthPipeStepConfig
    };
};
