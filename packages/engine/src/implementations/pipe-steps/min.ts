import { PipeStep, PipeStepConfig, PipeStepValidationError } from '../../pipe';
import { Injectable } from '@axisparkjs/di';
import { ParameterDefinition } from '../../parameter';
import { PipeValueChecker } from './pipe-value-checker';

export interface MinPipeStepConfig extends PipeStepConfig {
    value: number;
}

@Injectable()
export class MinPipeStep implements PipeStep<number, number> {
    execute(parameter: ParameterDefinition, config: MinPipeStepConfig): any {
        const value = PipeValueChecker.number(parameter);
        if (value < config.value) {
            throw new PipeStepValidationError(parameter, `Value must be greater than or equal to ${config.value}.`);
        }

        return parameter.value;
    }
}

/**
 * A decorator for applying the `MinPipeStep` to a method parameter. It uses the `Pipe` decorator to define a pipe step that validates the parameter value against the specified minimum. If the value is less than the defined minimum, a `PipeStepValidationError` is thrown. This allows the decorated method parameter to enforce numeric constraints, ensuring that it meets the specified minimum requirement. A missing value, or one that is not a number, is rejected too; numeric strings such as `'5'` are accepted and are not converted.
 * @param value The minimum value allowed for the parameter.
 * @returns A pipe decorator that applies the `MinPipeStep` with the specified minimum value.
 */
export const Min = (value: number) => {
    return {
        pipeStep: MinPipeStep,
        PipeStepConfig: { value } as MinPipeStepConfig
    };
};
