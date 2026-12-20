import { InstrumentationRunner } from './instrumentation-runner';

describe('InstrumentationRunner', () => {
    it('should run the work through the hook and return its result', async () => {
        const events: string[] = [];
        const result = await InstrumentationRunner.run(
            async (next) => {
                events.push('before');
                events.push(`result ${await next()}`);
                events.push('after');
            },
            async () => {
                events.push('work');
                return 42;
            }
        );

        expect(result).toBe(42);
        expect(events).toEqual(['before', 'work', 'result 42', 'after']);
    });

    it('should throw the error of the work, also when the hook does not propagate it', async () => {
        const error = new Error('failed');

        await expect(
            InstrumentationRunner.run(
                async (next) => {
                    await next().catch(() => undefined);
                },
                async () => {
                    throw error;
                }
            )
        ).rejects.toBe(error);
    });

    it('should run the work when the hook does not call next', async () => {
        const work = jest.fn(async () => 'value');

        await expect(InstrumentationRunner.run(async () => undefined, work)).resolves.toBe('value');
        expect(work).toHaveBeenCalledTimes(1);
    });

    it('should run the work only once when the hook calls next twice', async () => {
        const work = jest.fn(async () => 'value');

        await InstrumentationRunner.run(async (next) => {
            await next();
            await next();
        }, work);

        expect(work).toHaveBeenCalledTimes(1);
    });

    it('should throw the error of the hook', async () => {
        const error = new Error('hook');

        await expect(
            InstrumentationRunner.run(
                async () => {
                    throw error;
                },
                async () => 'value'
            )
        ).rejects.toBe(error);
    });

    it('should throw the error of the hook when the work also fails', async () => {
        const error = new Error('hook');

        await expect(
            InstrumentationRunner.run(
                async (next) => {
                    void next();
                    throw error;
                },
                async () => {
                    throw new Error('work');
                }
            )
        ).rejects.toBe(error);
    });
});
