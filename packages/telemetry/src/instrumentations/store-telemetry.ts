import { StoreContext, StoreFactory, StoreKind, StoreProvider } from '@axisparkjs/store';
import { Histogram, Meter } from '@opentelemetry/api';
import { TelemetryAttributes as A, TelemetryMetrics } from '../semantics';
import { TelemetrySignals } from './telemetry-signals';

/**
 * Instruments the stores created by a `StoreProvider`, so the duration of each of their operations is recorded in the
 * `axispark.store.operation.duration` histogram, with the kind of the store, the operation (the name of the method, such as `get`,
 * `consume` or `acquire`) and the `error.type` of the operations that fail. The locks returned by the lock stores are instrumented too,
 * so `release` and `extend` are recorded.
 *
 * ```ts
 * HttpPluginOptionsFactory.create({ rateLimitStore: StoreTelemetry.instrument(RedisStore('main')) });
 * ```
 *
 * The operations are recorded only while the `TelemetryPlugin` is registered with metrics: without it, the instrumented stores call the
 * stores of the provider directly.
 */
export class StoreTelemetryStatic {
    private duration?: Histogram;

    /**
     * Sets the meter that records the operations. The `TelemetryPlugin` calls it when it is registered, and with `undefined` when it stops.
     * @param meter The meter, or undefined to stop recording.
     */
    public register(meter?: Meter): void {
        this.duration = meter?.createHistogram(TelemetryMetrics.STORE_OPERATION_DURATION, {
            description: 'The duration of the operations of the stores.',
            unit: 's'
        });
    }

    /**
     * Returns a provider with the same kinds as the given one, whose stores record the duration of each operation.
     * @param provider The provider of the stores, such as `MemoryStore()` or `RedisStore('NAME')`.
     * @returns The instrumented provider.
     */
    public instrument<K extends StoreKind>(provider: StoreProvider<K>): StoreProvider<K> {
        const create = provider as unknown as StoreFactory<StoreKind>;
        const instrumented = async (kind: StoreKind, context: StoreContext) => this.wrap(await create(kind, context), kind);
        return instrumented as unknown as StoreProvider<K>;
    }

    private wrap<T extends object>(target: T, kind: string): T {
        return new Proxy(target, {
            get: (object, property, receiver) => {
                const value = Reflect.get(object, property, receiver);
                if (typeof value !== 'function' || typeof property !== 'string' || property === 'constructor') return value;
                return (...args: unknown[]) => this.measure(kind, property, () => value.apply(object, args));
            }
        });
    }

    private measure(kind: string, operation: string, call: () => unknown): unknown {
        const duration = this.duration;
        if (!duration) return call();

        const start = performance.now();
        const record = (error?: unknown) => {
            const attributes: Record<string, string> = { [A.STORE_KIND]: kind, [A.STORE_OPERATION]: operation };
            if (error !== undefined) attributes[A.ERROR_TYPE] = TelemetrySignals.errorTypeOf(error);
            duration.record(TelemetrySignals.secondsSince(start), attributes);
        };
        const succeed = (result: unknown) => {
            record();
            // The locks returned by `acquire` are instrumented, so their `release` and `extend` are recorded too.
            return operation === 'acquire' && typeof result === 'object' && result !== null ? this.wrap(result, kind) : result;
        };

        let result: unknown;
        try {
            result = call();
        } catch (error) {
            record(error);
            throw error;
        }
        if (!StoreTelemetryStatic.isPromise(result)) return succeed(result);
        return result.then(succeed, (error: unknown) => {
            record(error);
            throw error;
        });
    }

    private static isPromise(value: unknown): value is Promise<unknown> {
        return typeof (value as Promise<unknown> | undefined)?.then === 'function';
    }
}

/**
 * The `StoreTelemetryStatic` instance that instruments the stores of a `StoreProvider` and records their operations while the
 * `TelemetryPlugin` is registered.
 */
export const StoreTelemetry = new StoreTelemetryStatic();
