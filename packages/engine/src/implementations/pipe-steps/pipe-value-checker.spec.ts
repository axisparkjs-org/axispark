import { ParameterDefinition } from '../../parameter';
import { PipeStep, PipeStepValidationError } from '../../pipe';
import { MaxPipeStep } from './max';
import { MaxLengthPipeStep } from './max-length';
import { MinPipeStep } from './min';
import { MinLengthPipeStep } from './min-length';
import { RangePipeStep } from './range';
import { RegexPipeStep } from './regex';

describe('Validation pipe-steps with missing or wrongly typed values', () => {
    const run = (step: PipeStep<any, any>, config: object, value: unknown) => () =>
        step.execute({ parameter: 'query', value } as unknown as ParameterDefinition, config);
    const numeric: [string, PipeStep<any, any>, object][] = [
        ['Min', new MinPipeStep(), { value: 3 }],
        ['Max', new MaxPipeStep(), { value: 10 }],
        ['Range', new RangePipeStep(), { min: 3, max: 10 }]
    ];
    const lengths: [string, PipeStep<any, any>, object][] = [
        ['MinLength', new MinLengthPipeStep(), { value: 2 }],
        ['MaxLength', new MaxLengthPipeStep(), { value: 3 }]
    ];
    const regex: [string, PipeStep<any, any>, object][] = [['Regex', new RegexPipeStep(), { pattern: /./ }]];

    it.each([...numeric, ...lengths, ...regex])('%s should reject a missing value', (_name, step, config) => {
        for (const value of [undefined, null]) {
            expect(run(step, config, value)).toThrow(PipeStepValidationError);
            expect(run(step, config, value)).toThrow("Validation failed for 'query': Value is required.");
        }
    });

    it.each(numeric)('%s should reject a value that is not a number', (_name, step, config) => {
        for (const value of ['abc', '', ' ', Number.NaN, true, {}, [5]]) {
            expect(run(step, config, value)).toThrow(PipeStepValidationError);
            expect(run(step, config, value)).toThrow('Value must be a number.');
        }
    });

    it.each(numeric)('%s should compare numeric strings as numbers, without converting them', (_name, step, config) => {
        for (const value of ['5', '10', 5n]) expect(run(step, config, value)()).toBe(value);
    });

    it('should reject the numeric strings out of the limits', () => {
        expect(run(new MinPipeStep(), { value: 3 }, '2')).toThrow('Value must be greater than or equal to 3.');
        expect(run(new MaxPipeStep(), { value: 9 }, '10')).toThrow('Value must be less than or equal to 9.');
        expect(run(new RangePipeStep(), { min: 3, max: 9 }, '10')).toThrow('Value must be between 3 and 9.');
    });

    it.each(lengths)('%s should reject a value without length', (_name, step, config) => {
        for (const value of [123, true, {}]) expect(run(step, config, value)).toThrow('Value must be a string or an array.');
    });

    it.each(lengths)('%s should accept arrays', (_name, step, config) => {
        expect(run(step, config, ['a', 'b'])()).toEqual(['a', 'b']);
    });

    it('Regex should reject objects and arrays, and accept numbers', () => {
        const step = new RegexPipeStep();

        for (const value of [{}, ['5']]) expect(run(step, { pattern: /./ }, value)).toThrow('Value must be a string.');
        expect(run(step, { pattern: /^\d$/ }, 5)()).toBe(5);
    });
});
