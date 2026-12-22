import { IntervalJobDefinition, JobDefinition, JobExecutionResult } from '@axisparkjs/schedule';
import { context, SpanStatusCode, trace } from '@opentelemetry/api';
import { TestTelemetry } from '../../test/test-telemetry';
import { JobTelemetry } from './job-telemetry';
import { TelemetrySignals } from './telemetry-signals';

describe('JobTelemetry', () => {
    let otel: TestTelemetry;
    let telemetry: JobTelemetry;
    const scheduledAt = new Date(2026, 0, 1);

    beforeEach(() => {
        otel = new TestTelemetry().register();
        telemetry = new JobTelemetry(new TelemetrySignals(otel.tracer(), otel.meter()));
    });

    afterEach(async () => {
        await otel.shutdown();
    });

    const job = (exclusive?: { mode: 'once-per-occurrence' | 'no-overlap' }): JobDefinition =>
        new IntervalJobDefinition('cleanup', 1_000, async () => undefined).setExclusive(exclusive);
    const run = (definition: JobDefinition, result: JobExecutionResult) => telemetry.wrap(definition, scheduledAt, async () => result);

    it('should start a new root span for each occurrence, also inside another span', async () => {
        const parent = otel.tracer().startSpan('parent');

        await context.with(trace.setSpan(context.active(), parent), () => run(job(), { outcome: 'executed' }));
        parent.end();

        const span = otel.finishedSpans().find((item) => item.name === 'job cleanup');
        expect(span?.parentSpanContext).toBeUndefined();
        expect(span?.spanContext().traceId).not.toBe(parent.spanContext().traceId);
        expect(span?.attributes).toEqual({ 'axispark.job.name': 'cleanup', 'axispark.job.type': 'interval', outcome: 'executed' });
    });

    it('should run the job inside its span', async () => {
        let active: string | undefined;

        await telemetry.wrap(job(), scheduledAt, async () => {
            active = trace.getActiveSpan()?.spanContext().spanId;
            return { outcome: 'executed' };
        });

        expect(active).toBe(otel.finishedSpans()[0].spanContext().spanId);
    });

    it('should report the exclusive mode, the outcome and the skip reason', async () => {
        await run(job({ mode: 'once-per-occurrence' }), { outcome: 'skipped', skipReason: 'locked' });

        const [span] = otel.finishedSpans();
        expect(span.attributes).toMatchObject({
            'axispark.job.exclusive_mode': 'once-per-occurrence',
            outcome: 'skipped',
            'axispark.job.skip_reason': 'locked'
        });
        expect(span.status.code).toBe(SpanStatusCode.UNSET);
        expect((await otel.dataPoints('axispark.job.executions')).map(({ attributes, value }) => ({ attributes, value }))).toEqual([
            { attributes: { 'axispark.job.name': 'cleanup', outcome: 'skipped', 'axispark.job.skip_reason': 'locked' }, value: 1 }
        ]);
        expect((await otel.dataPoints('axispark.job.duration'))[0].attributes).toEqual({
            'axispark.job.name': 'cleanup',
            'axispark.job.type': 'interval',
            'axispark.job.exclusive_mode': 'once-per-occurrence',
            outcome: 'skipped',
            'axispark.job.skip_reason': 'locked'
        });
    });

    it('should record the error of the lock store without marking the span as an error', async () => {
        await run(job({ mode: 'no-overlap' }), { outcome: 'skipped', skipReason: 'lock_error', error: new Error('Redis is down') });

        const [span] = otel.finishedSpans();
        expect(span.attributes['error.type']).toBe('Error');
        expect(span.events.map((event) => event.name)).toEqual(['exception']);
        expect(span.status.code).toBe(SpanStatusCode.UNSET);
    });

    it('should mark the failed occurrences as errors', async () => {
        await run(job(), { outcome: 'failed', error: new RangeError('failed') });

        const [span] = otel.finishedSpans();
        expect(span.status).toEqual({ code: SpanStatusCode.ERROR, message: 'failed' });
        expect(span.attributes['error.type']).toBe('RangeError');
    });

    it('should record the occurrences whose execution rejects and rethrow the error', async () => {
        const error = new Error('unexpected');

        await expect(
            telemetry.wrap(job(), scheduledAt, async () => {
                throw error;
            })
        ).rejects.toBe(error);

        expect(otel.finishedSpans()[0].attributes.outcome).toBe('failed');
    });

    it('should count the missed executions and the lost locks', async () => {
        telemetry.missed(job());
        telemetry.lockLost(job());
        telemetry.lockLost(job());

        expect((await otel.dataPoints('axispark.job.missed')).map(({ attributes, value }) => ({ attributes, value }))).toEqual([
            { attributes: { 'axispark.job.name': 'cleanup' }, value: 1 }
        ]);
        expect((await otel.dataPoints('axispark.job.lock_lost'))[0].value).toBe(2);
    });

    it('should run the occurrences without signals', async () => {
        const disabled = new JobTelemetry(new TelemetrySignals(undefined, undefined));
        const next = jest.fn().mockResolvedValue({ outcome: 'executed' });

        await disabled.wrap(job(), scheduledAt, next);
        disabled.missed(job());
        disabled.lockLost(job());

        expect(next).toHaveBeenCalledTimes(1);
        expect(otel.finishedSpans()).toEqual([]);
    });
});
