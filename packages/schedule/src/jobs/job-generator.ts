import { Generator, Metadata, MetadataKeys, ClassType, MethodType } from '@axisparkjs/common';
import { ClassRegistry, Injectable, Injector } from '@axisparkjs/di';
import { JobDefinition } from './job-definition';
import { JobMetadata } from '../metadata';
import { Logger } from '@axisparkjs/logger';
import { SCHEDULE_LOGGER } from '../di/tokens';

/**
 * A generator for creating job definitions from metadata.
 */
@Injectable()
export class JobGenerator implements Generator<Promise<JobDefinition[]>> {
    constructor(private readonly injector: Injector) {}
    /**
     * Generates job definitions from metadata. An invalid job, such as one with a wrong cron expression, is logged and skipped, so it does not
     * prevent the valid ones from running.
     * @returns A promise resolving to an array of job definitions.
     */
    async generate(): Promise<JobDefinition[]> {
        const schedulers = ClassRegistry.getWithMetadata(MetadataKeys.SCHEDULER);
        const jobs: JobDefinition[] = [];

        for (const scheduler of schedulers) {
            const jobsMetadata = Metadata.get<JobMetadata[]>(MetadataKeys.JOB, scheduler) ?? [];

            for (const jobMetadata of jobsMetadata) {
                // The job methods are called directly, without the execution engine, and receive the abort signal of the execution.
                const method = async (signal: AbortSignal) => {
                    const jobInstance = await this.injector.get(scheduler as ClassType<JobDefinition>);
                    const jobMethod = (jobInstance[jobMetadata.propertyKey as keyof typeof jobInstance] as MethodType).bind(jobInstance);
                    await jobMethod(signal);
                };
                try {
                    jobs.push(JobDefinition.fromMetadata({ ...jobMetadata, target: scheduler }, method.bind(this)));
                } catch (error) {
                    // The logger is bound by the plugin after this class is created, so it is not injected in the constructor.
                    const logger = await this.injector.get<Logger>(SCHEDULE_LOGGER);
                    await logger.error(`Job ${jobMetadata.name} is not valid and will not run`, error as Error);
                }
            }
        }
        return jobs;
    }
}
