import { ParameterDefinition } from '../../parameter';
import { PipeStepValidationError } from '../../pipe';

/**
 * Static class that checks the type of the value that a validation pipe-step receives, before comparing it.
 */
export class PipeValueCheckerStatic {
    /**
     * Returns the value of a parameter as a number. A numeric string, such as `'5'`, is converted.
     * @param parameter The parameter to check.
     * @returns The number to compare.
     * @throws {PipeStepValidationError} When the value is missing or is not a number.
     */
    public number(parameter: ParameterDefinition): number | bigint {
        const value: unknown = this.required(parameter);
        if (typeof value === 'bigint') return value;

        const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
        if (typeof number !== 'number' || Number.isNaN(number)) throw new PipeStepValidationError(parameter, 'Value must be a number.');
        return number;
    }

    /**
     * Returns the length of the value of a parameter.
     * @param parameter The parameter to check.
     * @returns The number of characters of a string, or of items of an array.
     * @throws {PipeStepValidationError} When the value is missing, or is not a string or an array.
     */
    public length(parameter: ParameterDefinition): number {
        const value: unknown = this.required(parameter);
        if (typeof value !== 'string' && !Array.isArray(value)) throw new PipeStepValidationError(parameter, 'Value must be a string or an array.');
        return value.length;
    }

    /**
     * Returns the value of a parameter as text. Numbers and booleans are converted.
     * @param parameter The parameter to check.
     * @returns The text to compare.
     * @throws {PipeStepValidationError} When the value is missing, or is an object or an array.
     */
    public text(parameter: ParameterDefinition): string {
        const value: unknown = this.required(parameter);
        if (typeof value === 'object') throw new PipeStepValidationError(parameter, 'Value must be a string.');
        return String(value);
    }

    private required(parameter: ParameterDefinition): unknown {
        if (parameter.value === undefined || parameter.value === null) throw new PipeStepValidationError(parameter, 'Value is required.');
        return parameter.value;
    }
}

/**
 * Checks the type of the value that a validation pipe-step receives, before comparing it.
 */
export const PipeValueChecker = new PipeValueCheckerStatic();
