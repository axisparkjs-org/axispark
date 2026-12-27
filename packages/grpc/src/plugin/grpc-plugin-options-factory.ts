import { Factory } from '@axisparkjs/common';
import { GrpcPlugin } from './grpc-plugin';
import { GrpcPluginOptions } from './grpc-plugin-options';

/**
 * A factory class for creating the gRPC plugin options with their default values, allowing optional overrides.
 */
export class GrpcPluginOptionsFactoryStatic implements Factory<GrpcPluginOptions> {
    create(options?: Partial<Omit<GrpcPluginOptions, 'plugin'>>): GrpcPluginOptions {
        return {
            plugin: GrpcPlugin,
            protos: [],
            url: '0.0.0.0:50051',
            credentials: { type: 'insecure' },
            shutdownTimeout: 5000,
            maskErrors: true,
            health: true,
            reflection: false,
            timeout: false,
            timeoutOptions: { time: 5000 },
            rateLimit: false,
            ...options
        };
    }
}

/**
 * A singleton instance of GrpcPluginOptionsFactoryStatic.
 */
export const GrpcPluginOptionsFactory = new GrpcPluginOptionsFactoryStatic();
