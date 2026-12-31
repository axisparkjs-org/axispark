import { ClassIdentifier, ExecutionContext } from '@axisparkjs/engine';
import { Meter, Tracer } from '@opentelemetry/api';

/**
 * The tracer and the meter of the `TelemetryPlugin`, given to every instrumentation, with the helpers they share. A signal is `undefined`
 * when it is disabled in the options of the plugin, so its instrumentation records nothing.
 */
export class TelemetrySignals {
    constructor(
        public readonly tracer: Tracer | undefined,
        public readonly meter: Meter | undefined,
        private readonly ignore?: (context: ExecutionContext) => boolean
    ) {}

    /**
     * Whether the handler of the context is excluded from the instrumentation by the `ignore` option. A failing `ignore` excludes nothing.
     * @param context The execution context, with the target and the property key of the handler.
     */
    public ignores(context: ExecutionContext): boolean {
        if (!this.ignore) return false;
        try {
            return this.ignore(context);
        } catch {
            return false;
        }
    }

    /**
     * The value of the `axispark.handler` attribute: `Class.method`, with the class identified by `ClassIdentifier`, so two classes with the
     * same name are never mixed.
     */
    public static handlerOf(context: Pick<ExecutionContext, 'target' | 'propertyKey'>): string {
        return `${ClassIdentifier.of(context.target)}.${String(context.propertyKey)}`;
    }

    /** The value of the `error.type` attribute of an error: the name of its class, or `_OTHER` when it is not an error. */
    public static errorTypeOf(error: unknown): string {
        if (!(error instanceof Error)) return '_OTHER';
        const name = error.constructor?.name;
        return name && name !== 'Object' ? name : error.name;
    }

    /** The seconds elapsed since a `performance.now()` value. */
    public static secondsSince(start: number): number {
        return (performance.now() - start) / 1000;
    }
}
