import { InvalidTimeoutError } from './timeout-errors';

/**
 * Static class that validates the time of the timeouts, both the ones of `@Timeout()` and the default ones of the transports.
 */
export class TimeoutValidatorStatic {
    /** The longest delay of the timers of Node.js, in milliseconds (about 24.8 days). They use 1 ms for a longer delay. */
    public readonly MAX_TIME = 2 ** 31 - 1;

    /**
     * Checks that a time can be used as a timeout.
     * @param time The time in milliseconds.
     * @param subject What the time configures, used in the message of the error.
     * @param hint How to disable the timeout, used in the message of the error.
     * @throws {InvalidTimeoutError} When the time is not a number greater than 0, or is longer than `MAX_TIME`.
     */
    public validate(time: number, subject: string, hint: string): void {
        if (typeof time !== 'number' || Number.isNaN(time) || time <= 0) {
            throw new InvalidTimeoutError(time, `${subject} must be a number of milliseconds greater than 0. ${hint}`);
        }
        if (time > this.MAX_TIME) {
            throw new InvalidTimeoutError(time, `${subject} must not be greater than ${this.MAX_TIME} milliseconds (about 24.8 days). ${hint}`);
        }
    }
}

/**
 * Validates the time of the timeouts, both the ones of `@Timeout()` and the default ones of the transports.
 */
export const TimeoutValidator = new TimeoutValidatorStatic();
