import { HealthStatus } from '@axisparkjs/core';
import { status } from '@grpc/grpc-js';
import { FakeCall } from '../../test/fake-call';
import { GrpcHealthProto } from './grpc-health-proto';
import { GrpcHealthService } from './grpc-health-service';

describe('GrpcHealthService', () => {
    const engine = (...statuses: (HealthStatus | Error)[]) => ({
        checkApp: jest.fn(async () => {
            const next = statuses.length > 1 ? statuses.shift() : statuses[0];
            if (next instanceof Error) throw next;
            return { status: next };
        })
    });
    const create = (healthEngine = engine(HealthStatus.Healthy), interval = 5_000) =>
        new GrpcHealthService(healthEngine as any, ['users.v1.UserService'], interval);
    const callOf = (service?: string) => {
        const call = new FakeCall();
        call.request = service === undefined ? {} : { service };
        return call;
    };

    it('exposes the definition of the bundled proto', () => {
        expect(create().definition).toBe(GrpcHealthProto.packageDefinition[GrpcHealthProto.SERVICE]);
        expect(Object.keys(create().definition)).toEqual(['Check', 'Watch']);
    });

    it('resolves the status of the application and of the services', async () => {
        await expect(create(engine(HealthStatus.Healthy)).statusOf('')).resolves.toBe('SERVING');
        await expect(create(engine(HealthStatus.Unhealthy)).statusOf('')).resolves.toBe('NOT_SERVING');
        await expect(create(engine(HealthStatus.Unknown)).statusOf('')).resolves.toBe('UNKNOWN');
        await expect(create(engine(new Error('down'))).statusOf('')).resolves.toBe('NOT_SERVING');
        await expect(create().statusOf('users.v1.UserService')).resolves.toBe('SERVING');
        await expect(create().statusOf(GrpcHealthProto.SERVICE)).resolves.toBe('SERVING');
        await expect(create().statusOf('unknown')).resolves.toBeUndefined();
    });

    it('answers Check, with NOT_FOUND for an unknown service', async () => {
        const { implementation } = create();
        const callback = jest.fn();
        implementation.Check(callOf(), callback);
        implementation.Check(callOf('unknown'), callback);
        await new Promise((resolve) => setImmediate(resolve));

        expect(callback).toHaveBeenCalledWith(null, { status: 'SERVING' });
        expect(callback).toHaveBeenCalledWith({ code: status.NOT_FOUND, details: "Unknown service 'unknown'" });
    });

    it('sends the current status and every change to the Watch calls until they are cancelled', async () => {
        jest.useFakeTimers();
        try {
            const service = create(engine(HealthStatus.Healthy, HealthStatus.Healthy, HealthStatus.Unhealthy), 100);
            const call = callOf();
            service.implementation.Watch(call);
            await jest.advanceTimersByTimeAsync(0);
            expect(call.written).toEqual([{ status: 'SERVING' }]);

            await jest.advanceTimersByTimeAsync(100);
            expect(call.written).toEqual([{ status: 'SERVING' }]);
            await jest.advanceTimersByTimeAsync(100);
            expect(call.written).toEqual([{ status: 'SERVING' }, { status: 'NOT_SERVING' }]);

            call.cancel();
            await jest.advanceTimersByTimeAsync(500);
            expect(call.written).toHaveLength(2);
        } finally {
            jest.useRealTimers();
        }
    });

    it('sends SERVICE_UNKNOWN to Watch and ends the open calls when it stops', async () => {
        const service = create();
        const call = callOf('unknown');
        service.implementation.Watch(call);
        await new Promise((resolve) => setImmediate(resolve));
        expect(call.written).toEqual([{ status: 'SERVICE_UNKNOWN' }]);

        service.stop();
        expect(call.end).toHaveBeenCalled();
    });

    it('does not write to a cancelled Watch call', async () => {
        const call = callOf('');
        call.cancelled = true;
        create().implementation.Watch(call);
        await new Promise((resolve) => setImmediate(resolve));
        expect(call.written).toEqual([]);
    });
});
