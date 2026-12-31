import { Regex, RegexPipeStep } from './regex';
import { PipeStepValidationError } from '../../pipe';

describe('RegexPipeStep', () => {
    const step = new RegexPipeStep();
    const pattern = /^[a-z]+$/;

    it('should return the class when called as a function', () => {
        expect(Regex(pattern)).toStrictEqual({ pipeStep: RegexPipeStep, PipeStepConfig: { pattern } });
    });

    it.each([/^a$/g, /^a$/y])('should validate repeated values independently with %s', (pattern) => {
        const config = Regex(pattern).PipeStepConfig;
        for (let i = 0; i < 4; i++) {
            expect(step.execute({ value: 'a' } as any, config)).toBe('a');
        }
    });

    it('should preserve sticky matching at the start without changing the caller’s lastIndex', () => {
        const pattern = /a/y;
        pattern.lastIndex = 1;
        expect(() => step.execute({ value: 'ba' } as any, { pattern })).toThrow(PipeStepValidationError);
        expect(step.execute({ value: 'ab' } as any, { pattern })).toBe('ab');
        expect(pattern.lastIndex).toBe(1);
    });

    it.each([['abc'], ['hello'], ['test']])('should accept %p', (value) => {
        expect(step.execute({ value } as any, { pattern })).toBe(value);
    });

    it.each([['ABC'], ['123'], ['abc123'], ['']])('should throw for %p', (value) => {
        expect(() => step.execute({ value } as any, { pattern })).toThrow(PipeStepValidationError);
    });
});
