import type { JobDefinition } from '../jobs/job-definition';

/**
 * How an occurrence of a job ended:
 * - `executed`: the job ran and ended without errors.
 * - `skipped`: the job did not run, because it is exclusive and this instance did not get its lock (see `JobSkipReason`).
 * - `failed`: the job ran and threw an error, or it could not run, such as an exclusive job without a lock store.
 */
export type JobOutcome = 'executed' | 'skipped' | 'failed';

/**
 * Why an occurrence of an exclusive job was skipped: another instance holds its lock (`locked`), or the lock store failed (`lock_error`).
 */
export type JobSkipReason = 'locked' | 'lock_error';

/** The result of an occurrence of a job, given to the `JobInstrumentation`. */
export interface JobExecutionResult {
    /** How the occurrence ended. */
    outcome: JobOutcome;
    /** Why the occurrence was skipped, when the outcome is `skipped`. */
    skipReason?: JobSkipReason;
    /** The error of the job, when the outcome is `failed`, or of the lock store, when the skip reason is `lock_error`. */
    error?: Error;
}

/**
 * A hook that observes the occurrences of the scheduled jobs. Register it with `SchedulerRunner.registerInstrumentation()`. The
 * `TelemetryPlugin` of `@axisparkjs/telemetry` implements it with OpenTelemetry.
 */
export interface JobInstrumentation {
    /**
     * Runs an occurrence of a job, including the lock of the exclusive jobs. It must call `next` once and wait for it.
     * @param job The job.
     * @param scheduledAt The scheduled time of the occurrence.
     * @param next Runs the occurrence. It resolves with its result when it ends, and never rejects: the errors of the job are results.
     */
    wrap(job: JobDefinition, scheduledAt: Date, next: () => Promise<JobExecutionResult>): Promise<void>;
    /**
     * Called when the executions missed since `since` are skipped and the job is rescheduled, for example because the previous execution
     * took longer than the time to the next one. It must not throw.
     */
    missed?(job: JobDefinition, since: Date): void;
    /** Called when a `no-overlap` job loses its lock while it runs. It must not throw. */
    lockLost?(job: JobDefinition): void;
}
