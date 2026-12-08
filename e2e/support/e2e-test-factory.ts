import { Factory } from '@axisparkjs/common';
import { AxiSparkCore } from '@axisparkjs/core';
import { AxiSparkTestConfig, AxiSparkTestFactory } from '@axisparkjs/test';

const BASE_PORT = 20_000;
const PORTS_PER_WORKER = 10;

/**
 * Creates the test instances of the samples on ports reserved for the current Jest worker. A worker runs one spec file at a
 * time, so the spec files can run in parallel without port conflicts. The ports are below the ephemeral range of the system.
 */
export class E2eTestFactoryStatic implements Factory<AxiSparkCore> {
    /** The port of the instances created with `create()`. */
    public readonly port = this.portAt(0);

    /** The URL of the instances created with `create()`, without a final slash. */
    public readonly url = this.urlAt(0);

    /** Returns one of the ports of the worker, for the specs that run several instances at the same time. */
    public portAt(index: number): number {
        if (index >= PORTS_PER_WORKER) throw new RangeError(`Each worker only has ${PORTS_PER_WORKER} ports`);
        return BASE_PORT + Number(process.env.JEST_WORKER_ID ?? 1) * PORTS_PER_WORKER + index;
    }

    /** Returns the URL of one of the ports of the worker, without a final slash. */
    public urlAt(index: number): string {
        return `http://localhost:${this.portAt(index)}`;
    }

    /**
     * Creates a test instance whose plugins listen on the port of the worker, instead of the port of the sample.
     * @param config The configuration of the test instance.
     */
    public create(config: AxiSparkTestConfig): AxiSparkCore {
        const core = AxiSparkTestFactory.create(config);
        for (const { options } of core.used()) {
            if (options && 'port' in options) Object.assign(options, { port: this.port });
        }
        return core;
    }
}

export const E2eTestFactory = new E2eTestFactoryStatic();
