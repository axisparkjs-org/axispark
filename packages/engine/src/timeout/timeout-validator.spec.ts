import { InvalidTimeoutError } from './timeout-errors';
import { TimeoutValidator } from './timeout-validator';

describe('TimeoutValidator', () => {
    const validate = (time: number) => () => TimeoutValidator.validate(time, 'the time', 'Disable it.');

    it.each([1, 5000, 2 ** 31 - 1])('should accept %p', (time) => {
        expect(validate(time)).not.toThrow();
    });

    it.each([0, -1, Number.NaN, '5' as unknown as number])('should reject %p', (time) => {
        expect(validate(time)).toThrow(InvalidTimeoutError);
        expect(validate(time)).toThrow(`Invalid timeout '${time}': the time must be a number of milliseconds greater than 0. Disable it.`);
    });

    it.each([2 ** 31, 3e9, Number.POSITIVE_INFINITY])('should reject %p, which is longer than the timers of Node.js', (time) => {
        expect(validate(time)).toThrow(InvalidTimeoutError);
        expect(validate(time)).toThrow(`Invalid timeout '${time}': the time must not be greater than 2147483647 milliseconds (about 24.8 days). Disable it.`);
    });
});
