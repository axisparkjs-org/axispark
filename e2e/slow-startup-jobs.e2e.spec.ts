import { AxiSparkCore } from '@axisparkjs/core';
import { Logger } from '@axisparkjs/logger';
import { SchedulerService, TimeoutJobDefinition } from '@axisparkjs/schedule';
import { AxiSparkTestFactory } from '@axisparkjs/test';
import { app } from '@axisparkjs/samples/scheduling-jobs/src/app';

describe('Timeout jobs with a slow startup', () => {
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const run = jest.fn().mockResolvedValue(undefined);
    let axiSparkCore: AxiSparkCore;
    let scheduler: SchedulerService;

    beforeAll(async () => {
        const logger: any = { child: () => logger };
        for (const level of ['trace', 'debug', 'info', 'warn', 'error', 'fatal']) logger[level] = jest.fn();
        axiSparkCore = AxiSparkTestFactory.create({ app, providers: [{ token: Logger, useValue: logger }] });
        await axiSparkCore.init();

        scheduler = await axiSparkCore.get(SchedulerService);
        scheduler.registerJob(new TimeoutJobDefinition('enabled', 30, () => run('enabled')));
        scheduler.registerJob(new TimeoutJobDefinition('disabled', 30, () => run('disabled'), true));
        // Another plugin takes longer than the delay to start.
        await wait(80);
        await axiSparkCore.run();
    });

    afterAll(async () => {
        await axiSparkCore.destroy();
    });

    it('should run the job once after the startup, and the disabled job once after it is started', async () => {
        await wait(100);
        expect(run.mock.calls).toEqual([['enabled']]);

        scheduler.startJob('disabled');
        await wait(100);
        expect(run.mock.calls).toEqual([['enabled'], ['disabled']]);
    });
});
