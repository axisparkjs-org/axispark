import { SchedulerRunner } from './scheduler-runner';
import { DateJobDefinition, IntervalJobDefinition, JobDefinition, JobType, TimeoutJobDefinition } from '../jobs/job-definition';
import { CronExpression } from '../implementations';
import { InMemoryLockStore, Lock, LockStore } from '@axisparkjs/store';
import { SchedulerError } from '../errors';

describe('SchedulerRunner', () => {
    let runner: SchedulerRunner;
    let logger: { error: jest.Mock; warn: jest.Mock; debug: jest.Mock };

    beforeEach(() => {
        jest.useFakeTimers();

        logger = { error: jest.fn(), warn: jest.fn(), debug: jest.fn() };
        runner = new SchedulerRunner(logger as any);
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.clearAllMocks();
    });

    const createJob = (name = 'job'): jest.Mocked<JobDefinition> =>
        ({
            name,
            markStarted: jest.fn(),
            getNextExecutionTime: jest.fn(),
            getNextExecutionTimeAfter: jest.fn(),
            execute: jest.fn()
        }) as any;

    describe('start', () => {
        it('should schedule a job', () => {
            const job = createJob();
            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            runner.start(job);

            expect(runner.isRunning(job)).toBe(true);
        });

        it('should not schedule a running job twice', () => {
            const job = createJob();
            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            runner.start(job);
            runner.start(job);

            expect(job.getNextExecutionTime).toHaveBeenCalledTimes(1);
        });

        it('should ignore jobs without a next execution time', () => {
            const job = createJob();
            job.getNextExecutionTime.mockReturnValue(undefined);

            runner.start(job);

            expect(runner.isRunning(job)).toBe(false);
        });

        it('should ignore jobs scheduled in the past', () => {
            const job = createJob();
            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() - 1000));

            runner.start(job);

            expect(runner.isRunning(job)).toBe(false);
            expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Job job will not run because it has no more executions'));
        });

        it('should skip the missed executions of recurring jobs scheduled in the past', () => {
            const job = createJob();
            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() - 1000));
            job.getNextExecutionTimeAfter.mockReturnValue(new Date(Date.now() + 1000));

            runner.start(job);

            expect(job.getNextExecutionTimeAfter).toHaveBeenCalledWith(new Date());
            expect(runner.isRunning(job)).toBe(true);
            expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Job job skipped the executions missed since'));
        });
    });

    describe('timeout jobs', () => {
        it('should count the delay from the start of the job, although the startup is slower than the delay', async () => {
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = new TimeoutJobDefinition('timeout', 30, execute);
            jest.advanceTimersByTime(80);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(29);
            expect(execute).not.toHaveBeenCalled();
            await jest.advanceTimersByTimeAsync(1);
            expect(execute).toHaveBeenCalledTimes(1);

            await jest.advanceTimersByTimeAsync(1000);
            expect(execute).toHaveBeenCalledTimes(1);
            expect(logger.warn).not.toHaveBeenCalled();
        });

        it('should run once, and warn when it is started again after it ran', async () => {
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = new TimeoutJobDefinition('timeout', 30, execute);
            runner.start(job);
            await jest.advanceTimersByTimeAsync(30);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(1000);

            expect(execute).toHaveBeenCalledTimes(1);
            expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Job timeout will not run'));
        });

        it('should count the whole delay again when it is stopped before running and started again', async () => {
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = new TimeoutJobDefinition('timeout', 30, execute);
            runner.start(job);
            await jest.advanceTimersByTimeAsync(20);
            await runner.stop(job);
            await jest.advanceTimersByTimeAsync(100);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(29);
            expect(execute).not.toHaveBeenCalled();
            await jest.advanceTimersByTimeAsync(1);
            expect(execute).toHaveBeenCalledTimes(1);
        });

        it('should run again after its timeout is updated', async () => {
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = new TimeoutJobDefinition('timeout', 30, execute);
            runner.start(job);
            await jest.advanceTimersByTimeAsync(40);
            job.updateTimeout(50);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(50);

            expect(execute).toHaveBeenCalledTimes(2);
        });
    });

    describe('stop', () => {
        it('should stop a running job', () => {
            const job = createJob();
            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            runner.start(job);

            expect(runner.isRunning(job)).toBe(true);

            runner.stop(job);

            expect(runner.isRunning(job)).toBe(false);
        });

        it('should not fail when stopping a non-running job', () => {
            const job = createJob();

            expect(() => runner.stop(job)).not.toThrow();
        });
    });

    describe('execution', () => {
        it('should execute the scheduled job', async () => {
            const job = createJob();

            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            job.execute.mockResolvedValue(undefined);

            runner.start(job);

            await jest.advanceTimersByTimeAsync(1000);

            expect(job.execute).toHaveBeenCalledTimes(1);
            expect(runner.isRunning(job)).toBe(false);
        });

        it('should handle execution errors', async () => {
            const job = createJob();

            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            const error = new Error('boom');

            job.execute.mockRejectedValue(error);

            runner.start(job);

            await jest.advanceTimersByTimeAsync(1000);

            expect(logger.error).toHaveBeenCalledWith('Error executing job job', error);
        });

        it('should reschedule enabled jobs', async () => {
            const job = createJob();

            job.getNextExecutionTime.mockReturnValueOnce(new Date(Date.now() + 1000)).mockReturnValueOnce(new Date(Date.now() + 2000));

            job.execute.mockResolvedValue(undefined);

            runner.start(job);

            await jest.advanceTimersByTimeAsync(1000);

            expect(job.getNextExecutionTime).toHaveBeenCalledTimes(2);
            expect(runner.isRunning(job)).toBe(true);
        });

        it('should not reschedule a stopped job', async () => {
            const job = createJob();

            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            job.execute.mockImplementation(async () => {
                runner.stop(job);
            });

            runner.start(job);

            await jest.advanceTimersByTimeAsync(1000);

            expect(job.getNextExecutionTime).toHaveBeenCalledTimes(1);
            expect(runner.isRunning(job)).toBe(false);
        });
    });

    describe('executions longer than the time to the next one', () => {
        const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

        it('should keep running an interval job after a slow execution', async () => {
            const execute = jest.fn().mockImplementation(() => wait(1500));
            const job = new IntervalJobDefinition('slowInterval', 1000, execute);

            runner.start(job);

            // First execution from 1000 ms to 2500 ms. The execution at 2000 ms is skipped and the next one runs at 3500 ms.
            await jest.advanceTimersByTimeAsync(2500);
            expect(execute).toHaveBeenCalledTimes(1);
            expect(runner.isRunning(job)).toBe(true);
            expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Job slowInterval skipped the executions missed since'));

            await jest.advanceTimersByTimeAsync(1000);
            expect(execute).toHaveBeenCalledTimes(2);

            runner.stop(job);
        });

        it('should keep running a cron job after a slow execution', async () => {
            jest.setSystemTime(new Date(2026, 0, 1, 12, 0, 30));
            const execute = jest.fn().mockImplementation(() => wait(70_000));
            const job = JobDefinition.fromMetadata(
                { type: JobType.Cron, name: 'slowCron', value: CronExpression.EveryMinute, disabled: false } as any,
                execute
            );

            runner.start(job);

            // First execution from 12:01:00 to 12:02:10. The 12:02:00 slot is skipped and the next one runs at 12:03:00.
            await jest.advanceTimersByTimeAsync(30_000 + 70_000);
            expect(execute).toHaveBeenCalledTimes(1);
            expect(runner.isRunning(job)).toBe(true);
            expect(job.getNextExecutionTime()).toEqual(new Date(2026, 0, 1, 12, 2, 0));
            expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Job slowCron skipped the executions missed since'));

            await jest.advanceTimersByTimeAsync(49_999);
            expect(execute).toHaveBeenCalledTimes(1);

            await jest.advanceTimersByTimeAsync(1);
            expect(execute).toHaveBeenCalledTimes(2);

            runner.stop(job);
        });

        it('should never overlap two executions of the same job', async () => {
            let running = 0;
            let maxRunning = 0;
            const execute = jest.fn().mockImplementation(async () => {
                running++;
                maxRunning = Math.max(maxRunning, running);
                await wait(2500);
                running--;
            });
            const job = new IntervalJobDefinition('overlap', 1000, execute);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(20_000);
            runner.stop(job);

            expect(execute.mock.calls.length).toBeGreaterThan(1);
            expect(maxRunning).toBe(1);
        });
    });

    describe('delays longer than the maximum timer delay', () => {
        const MAX_TIMER_DELAY = 2 ** 31 - 1;
        const DAY = 24 * 60 * 60 * 1000;

        it('should wait without executing the job when the delay does not fit in one timer', async () => {
            const job = createJob();
            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 30 * DAY));
            job.execute.mockResolvedValue(undefined);

            runner.start(job);

            await jest.advanceTimersByTimeAsync(MAX_TIMER_DELAY);

            expect(job.execute).not.toHaveBeenCalled();
            expect(job.getNextExecutionTime).toHaveBeenCalledTimes(2);
            expect(runner.isRunning(job)).toBe(true);

            await jest.advanceTimersByTimeAsync(30 * DAY - MAX_TIMER_DELAY);

            expect(job.execute).toHaveBeenCalledTimes(1);
        });

        it('should not wait again when the job is stopped while waiting', async () => {
            const job = createJob();
            job.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 30 * DAY));

            runner.start(job);
            runner.stop(job);

            await jest.advanceTimersByTimeAsync(30 * DAY);

            expect(job.getNextExecutionTime).toHaveBeenCalledTimes(1);
            expect(job.execute).not.toHaveBeenCalled();
            expect(runner.isRunning(job)).toBe(false);
        });

        it('should run a yearly cron job once a year', async () => {
            jest.setSystemTime(new Date(2026, 0, 2));
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = JobDefinition.fromMetadata({ type: JobType.Cron, name: 'yearly', value: CronExpression.EveryYear, disabled: false } as any, execute);

            runner.start(job);

            await jest.advanceTimersByTimeAsync(new Date(2027, 0, 1).getTime() - Date.now() - 1);
            expect(execute).not.toHaveBeenCalled();

            await jest.advanceTimersByTimeAsync(1);
            expect(execute).toHaveBeenCalledTimes(1);

            await jest.advanceTimersByTimeAsync(new Date(2028, 0, 1).getTime() - Date.now() - 1);
            expect(execute).toHaveBeenCalledTimes(1);

            await jest.advanceTimersByTimeAsync(1);
            expect(execute).toHaveBeenCalledTimes(2);
            expect(runner.isRunning(job)).toBe(true);
        });

        it('should run an interval job once per interval', async () => {
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = new IntervalJobDefinition('interval', 30 * DAY, execute);

            runner.start(job);

            await jest.advanceTimersByTimeAsync(30 * DAY - 1);
            expect(execute).not.toHaveBeenCalled();

            await jest.advanceTimersByTimeAsync(1);
            expect(execute).toHaveBeenCalledTimes(1);

            await jest.advanceTimersByTimeAsync(30 * DAY);
            expect(execute).toHaveBeenCalledTimes(2);
        });

        it('should run a date job once at its date', async () => {
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = new DateJobDefinition('date', new Date(Date.now() + 30 * DAY), execute);

            runner.start(job);

            await jest.advanceTimersByTimeAsync(30 * DAY - 1);
            expect(execute).not.toHaveBeenCalled();

            await jest.advanceTimersByTimeAsync(1);
            expect(execute).toHaveBeenCalledTimes(1);

            await jest.advanceTimersByTimeAsync(30 * DAY);
            expect(execute).toHaveBeenCalledTimes(1);
            expect(runner.isRunning(job)).toBe(false);
        });

        it('should run a timeout job once after its timeout', async () => {
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = new TimeoutJobDefinition('timeout', 30 * DAY, execute);

            runner.start(job);

            await jest.advanceTimersByTimeAsync(30 * DAY - 1);
            expect(execute).not.toHaveBeenCalled();

            await jest.advanceTimersByTimeAsync(1);
            expect(execute).toHaveBeenCalledTimes(1);

            await jest.advanceTimersByTimeAsync(30 * DAY);
            expect(execute).toHaveBeenCalledTimes(1);
            expect(runner.isRunning(job)).toBe(false);
        });
    });

    describe('startAll', () => {
        it('should start the other jobs when one of them cannot be scheduled', () => {
            const invalid = createJob('invalid');
            const error = new Error('no next date');
            invalid.getNextExecutionTime.mockImplementation(() => {
                throw error;
            });
            const valid = createJob('valid');
            valid.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            runner.startAll([invalid, valid]);

            expect(logger.error).toHaveBeenCalledWith('Job invalid could not be started', error);
            expect(runner.isRunning(valid)).toBe(true);
        });

        it('should warn about a date job of the metadata whose date is in the past, without running it', () => {
            const execute = jest.fn();
            const metadata = { name: 'past', type: JobType.Date, value: new Date(Date.now() - 1000), target: class {}, propertyKey: 'run' };

            runner.startAll([JobDefinition.fromMetadata(metadata as any, execute)]);
            jest.advanceTimersByTime(5000);

            expect(execute).not.toHaveBeenCalled();
            expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Job past will not run'));
        });

        it('should start every job', () => {
            const job1 = createJob('job1');
            const job2 = createJob('job2');

            job1.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            job2.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            runner.startAll([job1, job2]);

            expect(runner.isRunning(job1)).toBe(true);
            expect(runner.isRunning(job2)).toBe(true);
        });
    });

    describe('stopAll', () => {
        it('should stop every job', () => {
            const job1 = createJob('job1');
            const job2 = createJob('job2');

            job1.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            job2.getNextExecutionTime.mockReturnValue(new Date(Date.now() + 1000));

            runner.startAll([job1, job2]);

            runner.stopAll([job1, job2]);

            expect(runner.isRunning(job1)).toBe(false);
            expect(runner.isRunning(job2)).toBe(false);
        });
    });

    describe('graceful stop', () => {
        const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
        const intervalJob = (execute: jest.Mock, name = 'slow') => new IntervalJobDefinition(name, 1_000, execute);
        const settled = (promise: Promise<unknown>) => {
            const state = { done: false };
            promise.then(() => (state.done = true));
            return state;
        };

        it('should report whether an execution is in progress', async () => {
            const job = intervalJob(jest.fn().mockImplementation(() => wait(500)));

            runner.start(job);
            expect(runner.isExecuting(job)).toBe(false);
            await jest.advanceTimersByTimeAsync(1_000);
            expect(runner.isExecuting(job)).toBe(true);
            expect(runner.isRunning(job)).toBe(true);
            await jest.advanceTimersByTimeAsync(500);
            expect(runner.isExecuting(job)).toBe(false);
            await runner.stop(job);
        });

        it('should wait for the running executions without starting new ones', async () => {
            const execute = jest.fn().mockImplementation(() => wait(3_000));
            const job = intervalJob(execute);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(1_000);
            const stop = settled(runner.stopAll([job], { timeout: 10_000 }));

            await jest.advanceTimersByTimeAsync(2_999);
            expect(stop.done).toBe(false);
            await jest.advanceTimersByTimeAsync(1);
            expect(stop.done).toBe(true);
            expect(runner.isExecuting(job)).toBe(false);

            await jest.advanceTimersByTimeAsync(10_000);
            expect(execute).toHaveBeenCalledTimes(1);
            expect(logger.warn).not.toHaveBeenCalled();
        });

        it('should return at once when no job is executing', async () => {
            const job = intervalJob(jest.fn());
            runner.start(job);

            await expect(runner.stopAll([job], { timeout: 10_000 })).resolves.toBeUndefined();
            expect(runner.isRunning(job)).toBe(false);
        });

        it('should wait until the executions end without a timeout', async () => {
            const job = intervalJob(jest.fn().mockImplementation(() => wait(60_000)));

            runner.start(job);
            await jest.advanceTimersByTimeAsync(1_000);
            const stop = settled(runner.stop(job));

            await jest.advanceTimersByTimeAsync(59_999);
            expect(stop.done).toBe(false);
            await jest.advanceTimersByTimeAsync(1);
            expect(stop.done).toBe(true);
        });

        it('should log a warning with the jobs that are still running when the timeout ends', async () => {
            const slow = intervalJob(
                jest.fn().mockImplementation(() => wait(5_000)),
                'slow'
            );
            const fast = intervalJob(
                jest.fn().mockImplementation(() => wait(500)),
                'fast'
            );

            runner.startAll([slow, fast]);
            await jest.advanceTimersByTimeAsync(1_000);
            const stop = settled(runner.stopAll([slow, fast], { timeout: 1_000 }));

            await jest.advanceTimersByTimeAsync(1_000);
            expect(stop.done).toBe(true);
            expect(runner.isExecuting(slow)).toBe(true);
            expect(logger.warn).toHaveBeenCalledWith('Stopped the scheduler without waiting for the running jobs after 1000ms: slow');
            await jest.advanceTimersByTimeAsync(4_000);
        });

        it('should not wait with a timeout of 0', async () => {
            const job = intervalJob(jest.fn().mockImplementation(() => wait(5_000)));

            runner.start(job);
            await jest.advanceTimersByTimeAsync(1_000);
            await runner.stopAll([job], { timeout: 0 });

            expect(runner.isExecuting(job)).toBe(true);
            expect(logger.warn).toHaveBeenCalledWith('Stopped the scheduler without waiting for the running jobs after 0ms: slow');
            await jest.advanceTimersByTimeAsync(5_000);
        });

        it('should abort the signal of the running executions so the jobs can end early', async () => {
            const steps: number[] = [];
            const execute = jest.fn().mockImplementation(async (signal: AbortSignal) => {
                for (let step = 0; step < 10; step++) {
                    if (signal.aborted) return;
                    steps.push(step);
                    await wait(1_000);
                }
            });
            const job = intervalJob(execute);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(1_000 + 2_500);
            const stop = settled(runner.stopAll([job], { timeout: 30_000 }));
            await jest.advanceTimersByTimeAsync(500);

            expect(stop.done).toBe(true);
            expect(steps).toEqual([0, 1, 2]);
            expect(execute).toHaveBeenCalledWith(expect.any(AbortSignal));
        });

        it('should pass a new signal to every execution after the job is started again', async () => {
            const signals: AbortSignal[] = [];
            const job = intervalJob(jest.fn().mockImplementation(async (signal: AbortSignal) => void signals.push(signal)));

            runner.start(job);
            await jest.advanceTimersByTimeAsync(1_000);
            await runner.stop(job);
            runner.start(job);
            await jest.advanceTimersByTimeAsync(1_000);
            await runner.stop(job);

            expect(signals).toHaveLength(2);
            expect(signals[1]).not.toBe(signals[0]);
            expect(signals[1].aborted).toBe(false);
        });

        it('should not wait for its own execution when a job stops itself', async () => {
            let stopped = false;
            const job: JobDefinition = intervalJob(
                jest.fn().mockImplementation(async () => {
                    await runner.stop(job);
                    stopped = true;
                })
            );

            runner.start(job);
            await jest.advanceTimersByTimeAsync(1_000);

            expect(stopped).toBe(true);
            expect(runner.isRunning(job)).toBe(false);
            expect(runner.isExecuting(job)).toBe(false);
        });

        describe('locks of the no-overlap jobs', () => {
            const noOverlap = (execute: jest.Mock) => new IntervalJobDefinition('slow', 1_000, execute).setExclusive({ mode: 'no-overlap', ttl: 1_000 });
            const createLock = () => ({
                key: 'schedule:slow',
                token: 't',
                extend: jest.fn().mockResolvedValue(true),
                release: jest.fn().mockResolvedValue(true)
            });

            it('should release the lock of a job that ends during the shutdown before the stop resolves', async () => {
                const store = new InMemoryLockStore();
                runner.useLockStore(store);
                const job = noOverlap(jest.fn().mockImplementation(() => wait(2_000)));

                runner.start(job);
                await jest.advanceTimersByTimeAsync(1_000 + 500);
                await expect(store.acquire('schedule:slow', 1)).resolves.toBeUndefined();

                const stop = runner.stopAll([job], { timeout: 10_000 });
                await jest.advanceTimersByTimeAsync(1_500);
                await stop;

                await expect(store.acquire('schedule:slow', 1)).resolves.toBeDefined();
            });

            it('should keep the lock and stop its heartbeat when the job exceeds the timeout', async () => {
                const lock = createLock();
                runner.useLockStore({ acquire: jest.fn().mockResolvedValue(lock) });
                const job = noOverlap(jest.fn().mockImplementation(() => wait(10_000)));

                runner.start(job);
                await jest.advanceTimersByTimeAsync(1_000 + 1_000);
                const extendsBeforeStop = lock.extend.mock.calls.length;
                await Promise.all([runner.stopAll([job], { timeout: 1_000 }), jest.advanceTimersByTimeAsync(1_000)]);
                const extendsAtTimeout = lock.extend.mock.calls.length;

                expect(extendsBeforeStop).toBe(2);
                expect(lock.release).not.toHaveBeenCalled();
                await jest.advanceTimersByTimeAsync(5_000);
                expect(lock.extend).toHaveBeenCalledTimes(extendsAtTimeout);
                expect(lock.release).not.toHaveBeenCalled();
                await jest.advanceTimersByTimeAsync(3_000);
            });
        });
    });

    describe('exclusive jobs', () => {
        const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
        let store: InMemoryLockStore;
        let other: SchedulerRunner;

        beforeEach(() => {
            jest.setSystemTime(new Date(2026, 0, 1, 12, 0, 30));
            store = new InMemoryLockStore();
            runner.useLockStore(store);
            other = new SchedulerRunner(logger as any);
            other.useLockStore(store);
        });

        const cronJob = (execute: jest.Mock, exclusive: any = true) =>
            JobDefinition.fromMetadata({ type: JobType.Cron, name: 'cron', value: CronExpression.EveryMinute, disabled: false, exclusive } as any, execute);

        it('should report an error when no lock store is registered', async () => {
            const execute = jest.fn().mockResolvedValue(undefined);
            const unconfigured = new SchedulerRunner(logger as any);
            unconfigured.start(cronJob(execute));

            await jest.advanceTimersByTimeAsync(30_000);

            expect(execute).not.toHaveBeenCalled();
            expect(logger.error).toHaveBeenCalledWith('Error executing job cron', expect.any(SchedulerError));
            unconfigured.stopAll([]);
        });

        it('should run each occurrence of a cron job on only one instance', async () => {
            const first = jest.fn().mockResolvedValue(undefined);
            const second = jest.fn().mockResolvedValue(undefined);
            const firstJob = cronJob(first);
            const secondJob = cronJob(second);

            runner.start(firstJob);
            other.start(secondJob);
            await jest.advanceTimersByTimeAsync(30_000 + 60_000 * 2);

            expect(first.mock.calls.length + second.mock.calls.length).toBe(3);
            expect(logger.debug).toHaveBeenCalledWith('Job cron skipped because another instance holds its lock');
            expect(logger.warn).not.toHaveBeenCalled();
            expect(runner.isRunning(firstJob)).toBe(true);
            expect(other.isRunning(secondJob)).toBe(true);

            runner.stop(firstJob);
            other.stop(secondJob);
        });

        it('should keep the lock of an occurrence until the next occurrence', async () => {
            const acquire = jest.spyOn(store, 'acquire');
            const job = cronJob(jest.fn().mockResolvedValue(undefined));

            runner.start(job);
            await jest.advanceTimersByTimeAsync(30_000);

            expect(acquire).toHaveBeenCalledWith(`schedule:cron:${new Date(2026, 0, 1, 12, 1).toISOString()}`, 60_000);
            await expect(store.acquire(`schedule:cron:${new Date(2026, 0, 1, 12, 1).toISOString()}`, 1)).resolves.toBeUndefined();
            runner.stop(job);
        });

        it('should use the configured time to live of the lock', async () => {
            const acquire = jest.spyOn(store, 'acquire');
            const job = cronJob(jest.fn().mockResolvedValue(undefined), { ttl: 5_000 });

            runner.start(job);
            await jest.advanceTimersByTimeAsync(30_000);

            expect(acquire).toHaveBeenCalledWith(expect.any(String), 5_000);
            runner.stop(job);
        });

        it('should use a default time to live for the jobs that are not recurring', async () => {
            const acquire = jest.spyOn(store, 'acquire');
            const job = new DateJobDefinition('date', new Date(Date.now() + 1_000), jest.fn().mockResolvedValue(undefined)).setExclusive(true);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(1_000);

            expect(acquire).toHaveBeenCalledWith(expect.stringMatching(/^schedule:date:/), 60_000);
        });

        it('should run an interval job once per interval on instances started at different times', async () => {
            const first = jest.fn().mockResolvedValue(undefined);
            const second = jest.fn().mockResolvedValue(undefined);
            jest.setSystemTime(new Date(2026, 0, 1, 12, 0, 0, 100));
            const firstJob = new IntervalJobDefinition('interval', 1_000, first).setExclusive(true);
            runner.start(firstJob);
            await jest.advanceTimersByTimeAsync(400);
            const secondJob = new IntervalJobDefinition('interval', 1_000, second).setExclusive(true);
            other.start(secondJob);

            await jest.advanceTimersByTimeAsync(10_000);

            expect(first.mock.calls.length + second.mock.calls.length).toBe(10);
            runner.stop(firstJob);
            other.stop(secondJob);
        });

        it('should skip the occurrence when the lock cannot be acquired', async () => {
            const error = new Error('Redis is down');
            const failing: LockStore = { acquire: jest.fn().mockRejectedValue(error) };
            runner.useLockStore(failing);
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = cronJob(execute);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(30_000);

            expect(execute).not.toHaveBeenCalled();
            expect(logger.error).toHaveBeenCalledWith('Job cron skipped because its lock could not be acquired', error);
            expect(job.getNextExecutionTime()).toEqual(new Date(2026, 0, 1, 12, 2));
            expect(runner.isRunning(job)).toBe(true);
            runner.stop(job);
        });

        describe('no-overlap', () => {
            const noOverlap = (execute: jest.Mock, ttl?: number) => new IntervalJobDefinition('slow', 1_000, execute).setExclusive({ mode: 'no-overlap', ttl });

            it('should not run on two instances at the same time and release the lock when it ends', async () => {
                let running = 0;
                let maxRunning = 0;
                const execute = jest.fn().mockImplementation(async () => {
                    running++;
                    maxRunning = Math.max(maxRunning, running);
                    await wait(1_500);
                    running--;
                });
                const firstJob = noOverlap(execute);
                const secondJob = noOverlap(execute);

                runner.start(firstJob);
                other.start(secondJob);
                await jest.advanceTimersByTimeAsync(10_000);
                runner.stop(firstJob);
                other.stop(secondJob);
                await jest.advanceTimersByTimeAsync(2_000);

                expect(execute.mock.calls.length).toBeGreaterThan(1);
                expect(maxRunning).toBe(1);
                await expect(store.acquire('schedule:slow', 1)).resolves.toBeDefined();
            });

            it('should extend the lock every half of its time to live while the job runs', async () => {
                const lock = { key: 'schedule:slow', token: 't', extend: jest.fn().mockResolvedValue(true), release: jest.fn().mockResolvedValue(true) };
                const lockStore: LockStore = { acquire: jest.fn().mockResolvedValue(lock) };
                runner.useLockStore(lockStore);
                const job = noOverlap(
                    jest.fn().mockImplementation(() => wait(2_500)),
                    1_000
                );

                runner.start(job);
                await jest.advanceTimersByTimeAsync(1_000 + 2_500);
                runner.stop(job);

                expect(lockStore.acquire).toHaveBeenCalledWith('schedule:slow', 1_000);
                // The job runs 2500 ms: the lock is extended at 500, 1000, 1500 and 2000 ms, and released when the job ends.
                expect(lock.extend).toHaveBeenCalledTimes(4);
                expect(lock.extend).toHaveBeenCalledWith(1_000);
                expect(lock.release).toHaveBeenCalledTimes(1);
            });

            it('should use a default time to live of 30 seconds', async () => {
                const acquire = jest.spyOn(store, 'acquire');
                const job = noOverlap(jest.fn().mockResolvedValue(undefined));

                runner.start(job);
                await jest.advanceTimersByTimeAsync(1_000);
                runner.stop(job);

                expect(acquire).toHaveBeenCalledWith('schedule:slow', 30_000);
            });

            it('should report the errors of the lock without stopping the job', async () => {
                const lock: Lock = {
                    key: 'schedule:slow',
                    token: 't',
                    extend: jest.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('extend')),
                    release: jest.fn().mockRejectedValue(new Error('release'))
                };
                runner.useLockStore({ acquire: jest.fn().mockResolvedValue(lock) });
                const execute = jest.fn().mockImplementation(() => wait(1_200));
                const job = noOverlap(execute, 1_000);

                runner.start(job);
                await jest.advanceTimersByTimeAsync(1_000 + 1_200);
                runner.stop(job);

                expect(execute).toHaveBeenCalledTimes(1);
                expect(logger.warn).toHaveBeenCalledWith('Job slow lost its lock while running');
                expect(logger.error).toHaveBeenCalledWith('Job slow could not extend its lock', expect.any(Error));
                expect(logger.error).toHaveBeenCalledWith('Job slow could not release its lock', expect.any(Error));
            });
        });
    });

    describe('instrumentation', () => {
        const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
        let results: unknown[];
        let instrumentation: { wrap: jest.Mock; missed: jest.Mock; lockLost: jest.Mock };

        beforeEach(() => {
            jest.setSystemTime(new Date(2026, 0, 1, 12, 0, 30));
            results = [];
            instrumentation = {
                wrap: jest.fn(async (_job, _scheduledAt, next) => {
                    results.push(await next());
                }),
                missed: jest.fn(),
                lockLost: jest.fn()
            };
            SchedulerRunner.registerInstrumentation(instrumentation);
        });

        afterEach(() => {
            SchedulerRunner.registerInstrumentation(undefined);
        });

        const cronJob = (execute: jest.Mock, exclusive: any = false) =>
            JobDefinition.fromMetadata({ type: JobType.Cron, name: 'cron', value: CronExpression.EveryMinute, disabled: false, exclusive } as any, execute);

        it('should run each occurrence through the instrumentation with its scheduled time', async () => {
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = cronJob(execute);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(30_000);
            runner.stop(job);

            expect(instrumentation.wrap).toHaveBeenCalledWith(job, new Date(2026, 0, 1, 12, 1), expect.any(Function));
            expect(execute).toHaveBeenCalledTimes(1);
            expect(results).toEqual([{ outcome: 'executed' }]);
        });

        it('should report the failed occurrences with their error, and still log it', async () => {
            const error = new Error('failed');
            const job = cronJob(jest.fn().mockRejectedValue(error));

            runner.start(job);
            await jest.advanceTimersByTimeAsync(30_000);
            runner.stop(job);

            expect(results).toEqual([{ outcome: 'failed', error }]);
            expect(logger.error).toHaveBeenCalledWith('Error executing job cron', error);
        });

        it('should report the occurrences skipped because another instance holds the lock', async () => {
            const store = new InMemoryLockStore();
            const other = new SchedulerRunner(logger as any);
            runner.useLockStore(store);
            other.useLockStore(store);
            const first = cronJob(jest.fn().mockResolvedValue(undefined), true);
            const second = cronJob(jest.fn().mockResolvedValue(undefined), true);

            runner.start(first);
            other.start(second);
            await jest.advanceTimersByTimeAsync(30_000);
            runner.stop(first);
            other.stop(second);

            expect(results).toEqual(expect.arrayContaining([{ outcome: 'executed' }, { outcome: 'skipped', skipReason: 'locked', error: undefined }]));
        });

        it('should report the occurrences skipped because the lock store failed', async () => {
            const error = new Error('Redis is down');
            runner.useLockStore({ acquire: jest.fn().mockRejectedValue(error) });
            const job = cronJob(jest.fn(), true);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(30_000);
            runner.stop(job);

            expect(results).toEqual([{ outcome: 'skipped', skipReason: 'lock_error', error }]);
        });

        it('should report the jobs that lose their lock while they run', async () => {
            const lock: Lock = { key: 'schedule:slow', token: 't', extend: jest.fn().mockResolvedValue(false), release: jest.fn().mockResolvedValue(true) };
            runner.useLockStore({ acquire: jest.fn().mockResolvedValue(lock) });
            const job = new IntervalJobDefinition(
                'slow',
                1_000,
                jest.fn().mockImplementation(() => wait(700))
            ).setExclusive({ mode: 'no-overlap', ttl: 1_000 });

            runner.start(job);
            await jest.advanceTimersByTimeAsync(1_000 + 700);
            runner.stop(job);

            expect(instrumentation.lockLost).toHaveBeenCalledWith(job);
            expect(results).toEqual([{ outcome: 'executed' }]);
        });

        it('should report the missed executions when a job is rescheduled', () => {
            const job = createJob();
            const since = new Date(Date.now() - 1000);
            job.getNextExecutionTime.mockReturnValue(since);
            job.getNextExecutionTimeAfter.mockReturnValue(new Date(Date.now() + 1000));

            runner.start(job);
            runner.stop(job);

            expect(instrumentation.missed).toHaveBeenCalledWith(job, since);
        });

        it('should log the errors of the instrumentation and keep scheduling the job', async () => {
            const error = new Error('instrumentation');
            instrumentation.wrap.mockRejectedValue(error);
            const execute = jest.fn().mockResolvedValue(undefined);
            const job = cronJob(execute);

            runner.start(job);
            await jest.advanceTimersByTimeAsync(30_000);

            expect(logger.error).toHaveBeenCalledWith('Error in the instrumentation of job cron', error);
            expect(runner.isRunning(job)).toBe(true);
            runner.stop(job);
        });
    });
});
