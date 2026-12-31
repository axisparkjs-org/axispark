import { JobDefinition, JobExecutionResult, JobInstrumentation } from '@axisparkjs/schedule';
import { Attributes, context as otelContext, Counter, Histogram, ROOT_CONTEXT, Span, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import { TelemetryAttributes as A, TelemetryMetrics } from '../semantics';
import { TelemetrySignals } from './telemetry-signals';

/**
 * Observes the occurrences of the scheduled jobs. Each occurrence starts a new root span, named `job <name>`, and is recorded in the
 * `axispark.job.duration` histogram and the `axispark.job.executions` counter, with its outcome and skip reason. The missed executions and
 * the lost locks are counted in `axispark.job.missed` and `axispark.job.lock_lost`.
 *
 * Seeing which instance ran each occurrence needs `service.instance.id` in the `Resource` of the SDK.
 */
export class JobTelemetry implements JobInstrumentation {
    private readonly duration?: Histogram;
    private readonly executions?: Counter;
    private readonly missedCounter?: Counter;
    private readonly lockLostCounter?: Counter;

    constructor(private readonly signals: TelemetrySignals) {
        const meter = signals.meter;
        this.duration = meter?.createHistogram(TelemetryMetrics.JOB_DURATION, { description: 'The duration of the occurrences of the jobs.', unit: 's' });
        this.executions = meter?.createCounter(TelemetryMetrics.JOB_EXECUTIONS, { description: 'The occurrences of the jobs, by outcome.' });
        this.missedCounter = meter?.createCounter(TelemetryMetrics.JOB_MISSED, {
            description: 'The times a job skipped its missed executions and was rescheduled.'
        });
        this.lockLostCounter = meter?.createCounter(TelemetryMetrics.JOB_LOCK_LOST, {
            description: 'The times a no-overlap job lost its lock while it ran.'
        });
    }

    public async wrap(job: JobDefinition, _scheduledAt: Date, next: () => Promise<JobExecutionResult>): Promise<void> {
        const attributes: Attributes = { [A.JOB_NAME]: job.name, [A.JOB_TYPE]: job.type };
        if (job.exclusive) attributes[A.JOB_EXCLUSIVE_MODE] = job.exclusive.mode;

        // Each occurrence is a new trace: it is not caused by the code that scheduled it.
        const span = this.signals.tracer?.startSpan(`job ${job.name}`, { root: true, kind: SpanKind.INTERNAL, attributes }, ROOT_CONTEXT);
        const start = performance.now();
        let result: JobExecutionResult;
        try {
            result = span ? await otelContext.with(trace.setSpan(ROOT_CONTEXT, span), next) : await next();
        } catch (error) {
            result = { outcome: 'failed', error: error as Error };
            this.end(span, start, attributes, result);
            throw error;
        }
        this.end(span, start, attributes, result);
    }

    public missed(job: JobDefinition): void {
        this.missedCounter?.add(1, { [A.JOB_NAME]: job.name });
    }

    public lockLost(job: JobDefinition): void {
        this.lockLostCounter?.add(1, { [A.JOB_NAME]: job.name });
    }

    private end(span: Span | undefined, start: number, attributes: Attributes, result: JobExecutionResult): void {
        const outcome: Attributes = { [A.OUTCOME]: result.outcome };
        if (result.skipReason) outcome[A.JOB_SKIP_REASON] = result.skipReason;

        this.duration?.record(TelemetrySignals.secondsSince(start), { ...attributes, ...outcome });
        this.executions?.add(1, { [A.JOB_NAME]: attributes[A.JOB_NAME], ...outcome });
        if (!span) return;

        span.setAttributes(outcome);
        if (result.error) {
            span.setAttribute(A.ERROR_TYPE, TelemetrySignals.errorTypeOf(result.error));
            span.recordException(result.error);
        }
        if (result.outcome === 'failed') span.setStatus({ code: SpanStatusCode.ERROR, message: result.error?.message });
        span.end();
    }
}
