import { Inject } from '@axisparkjs/di';
import { Check, Context, ExecutionTransport, Guard, RateLimitGenerator, RateLimitProcessor, StepPriority } from '@axisparkjs/engine';
import { GRPC_OPTIONS } from '../../di/tokens';
import { GrpcPluginOptions } from '../../plugin/grpc-plugin-options';
import { GrpcContext } from '../../types';
import { GrpcResourceExhaustedError } from '../errors';

/**
 * Applies the rate limits of the gRPC methods and raises a `GrpcResourceExhaustedError` when a client exceeds them, so the handler is not
 * invoked. The client receives a `RESOURCE_EXHAUSTED` status with the trailer `retry-after-ms`.
 */
@Guard({ transport: ExecutionTransport.Grpc, priority: StepPriority.Critical })
export class GrpcRateLimitGuard {
    constructor(
        private readonly rateLimitGenerator: RateLimitGenerator,
        private readonly rateLimitProcessor: RateLimitProcessor,
        @Inject(GRPC_OPTIONS) private readonly options: GrpcPluginOptions
    ) {}

    @Check()
    public async failedCheckRateLimit(@Context() context: GrpcContext): Promise<void> {
        const definition = this.rateLimitGenerator.generate(context);
        const decision = await this.rateLimitProcessor.process(definition, context);
        if (!decision || decision.allowed) return;

        throw new GrpcResourceExhaustedError(this.getMessage(decision.retryAfterMs), { metadata: { 'retry-after-ms': String(decision.retryAfterMs) } });
    }

    private getMessage(retryAfterMs: number): string {
        const message = this.options.rateLimitOptions?.message;
        if (typeof message === 'function') return message(retryAfterMs);
        return message ?? 'Too many requests. Please try again later.';
    }
}
