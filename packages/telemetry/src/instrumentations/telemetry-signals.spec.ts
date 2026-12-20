import { ExecutionContext } from '@axisparkjs/engine';
import { TelemetrySignals } from './telemetry-signals';

describe('TelemetrySignals', () => {
    class OrderController {}
    const context = { target: OrderController, propertyKey: 'create' } as unknown as ExecutionContext;

    it('should ignore nothing without an ignore option', () => {
        expect(new TelemetrySignals(undefined, undefined).ignores(context)).toBe(false);
    });

    it('should ignore the handlers excluded by the ignore option', () => {
        const signals = new TelemetrySignals(undefined, undefined, (ctx) => ctx.target === OrderController);

        expect(signals.ignores(context)).toBe(true);
    });

    it('should ignore nothing when the ignore option fails', () => {
        const signals = new TelemetrySignals(undefined, undefined, () => {
            throw new Error('ignore');
        });

        expect(signals.ignores(context)).toBe(false);
    });

    it('should name the handler with the class and the method', () => {
        expect(TelemetrySignals.handlerOf(context)).toBe('OrderController.create');
    });

    it('should name the type of an error with its class, its name or _OTHER', () => {
        class PaymentError extends Error {}
        const plain = Object.assign(Object.create(null), { name: 'Plain' });
        Object.setPrototypeOf(plain, Error.prototype);
        Object.defineProperty(plain, 'constructor', { value: Object });

        expect(TelemetrySignals.errorTypeOf(new PaymentError())).toBe('PaymentError');
        expect(TelemetrySignals.errorTypeOf(plain)).toBe('Plain');
        expect(TelemetrySignals.errorTypeOf('failure')).toBe('_OTHER');
    });

    it('should measure the seconds since a start', () => {
        jest.spyOn(performance, 'now').mockReturnValue(3_500);

        expect(TelemetrySignals.secondsSince(1_000)).toBe(2.5);
        jest.restoreAllMocks();
    });
});
