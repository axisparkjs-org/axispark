import { HealthEngine, HealthStatus } from '@axisparkjs/core';
import { sendUnaryData, ServerUnaryCall, ServerWritableStream, ServiceDefinition, status, UntypedServiceImplementation } from '@grpc/grpc-js';
import { GrpcHealthProto } from './grpc-health-proto';

/**
 * The serving status of the gRPC health checking protocol.
 */
export type GrpcServingStatus = 'UNKNOWN' | 'SERVING' | 'NOT_SERVING' | 'SERVICE_UNKNOWN';

interface HealthCheckRequest {
    service?: string;
}

/** The interval, in milliseconds, at which the open `Watch` calls check the status again. */
const DEFAULT_WATCH_INTERVAL = 5_000;

/**
 * The `grpc.health.v1.Health` service of the gRPC health checking protocol, served by the `GrpcPlugin` when `health` is enabled. It does
 * not run through the execution engine.
 *
 * - `Check` with an empty service answers with the health of the application, aggregated by the `HealthEngine` of `@axisparkjs/core`:
 *   `SERVING` when it is healthy, `NOT_SERVING` when it is unhealthy and `UNKNOWN` otherwise. A service of the application answers
 *   `SERVING`, and an unknown service is answered with the status `NOT_FOUND`.
 * - `Watch` sends the current status and every change, checked every 5 seconds while the call is open. An unknown service is
 *   `SERVICE_UNKNOWN`.
 */
export class GrpcHealthService {
    private readonly watches = new Set<{ timer: NodeJS.Timeout; call: ServerWritableStream<HealthCheckRequest, unknown> }>();

    /**
     * @param healthEngine The health engine of the application.
     * @param services The fully qualified names of the services of the application.
     * @param watchInterval The interval, in milliseconds, at which the `Watch` calls check the status.
     */
    constructor(
        private readonly healthEngine: HealthEngine,
        private readonly services: string[],
        private readonly watchInterval = DEFAULT_WATCH_INTERVAL
    ) {}

    /**
     * The definition of the health service.
     */
    public get definition(): ServiceDefinition {
        return GrpcHealthProto.packageDefinition[GrpcHealthProto.SERVICE] as ServiceDefinition;
    }

    /**
     * The implementation of the health service for `server.addService()`.
     */
    public get implementation(): UntypedServiceImplementation {
        return {
            Check: (call: ServerUnaryCall<HealthCheckRequest, unknown>, callback: sendUnaryData<unknown>) => void this.check(call, callback),
            Watch: (call: ServerWritableStream<HealthCheckRequest, unknown>) => void this.watch(call)
        };
    }

    /**
     * Resolves the serving status of a service.
     * @param service The fully qualified name of a service, or an empty string for the whole application.
     * @returns The serving status, or undefined when the service is unknown.
     */
    public async statusOf(service: string): Promise<GrpcServingStatus | undefined> {
        if (service === '') {
            try {
                const health = await this.healthEngine.checkApp();
                if (health.status === HealthStatus.Healthy) return 'SERVING';
                return health.status === HealthStatus.Unhealthy ? 'NOT_SERVING' : 'UNKNOWN';
            } catch {
                return 'NOT_SERVING';
            }
        }
        return service === GrpcHealthProto.SERVICE || this.services.includes(service) ? 'SERVING' : undefined;
    }

    /**
     * Ends the open `Watch` calls. The `GrpcPlugin` calls it when it stops.
     */
    public stop(): void {
        for (const watch of this.watches) {
            clearInterval(watch.timer);
            watch.call.end();
        }
        this.watches.clear();
    }

    private async check(call: ServerUnaryCall<HealthCheckRequest, unknown>, callback: sendUnaryData<unknown>): Promise<void> {
        const service = call.request.service ?? '';
        const servingStatus = await this.statusOf(service);
        if (servingStatus === undefined) callback({ code: status.NOT_FOUND, details: `Unknown service '${service}'` });
        else callback(null, { status: servingStatus });
    }

    private async watch(call: ServerWritableStream<HealthCheckRequest, unknown>): Promise<void> {
        if (call.cancelled) return;
        const service = call.request.service ?? '';
        let last: GrpcServingStatus | undefined;
        const send = async () => {
            const servingStatus = (await this.statusOf(service)) ?? 'SERVICE_UNKNOWN';
            if (servingStatus === last || call.cancelled) return;
            last = servingStatus;
            call.write({ status: servingStatus });
        };

        const watch = { timer: setInterval(() => void send(), this.watchInterval), call };
        this.watches.add(watch);
        call.once('cancelled', () => {
            clearInterval(watch.timer);
            this.watches.delete(watch);
        });
        await send();
    }
}
