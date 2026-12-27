import { Injectable } from '@axisparkjs/di';
import { Parameter, ParameterDefinition, ParameterResolver } from '@axisparkjs/engine';
import type { MetadataValue } from '@grpc/grpc-js';
import type { Readable } from 'node:stream';
import { GrpcCall, GrpcContext, GrpcParameter } from '../../types';

/**
 * A parameter decorator for injecting the request message of a unary or server streaming method.
 * @returns A parameter decorator.
 */
export const GrpcRequest = () => Parameter(GrpcParameter.Request);
/**
 * A parameter decorator for injecting the incoming messages of a client streaming or bidirectional streaming method, as an `AsyncIterable`.
 * Leaving the loop before the end of the stream does not close the call.
 * @returns A parameter decorator.
 */
export const GrpcStream = () => Parameter(GrpcParameter.Stream);
/**
 * A parameter decorator for injecting the metadata of the request. Without a key, it injects every key (in lower case) with its value, or
 * the list of its values when it has several; with a key, the first value of the key, or `undefined`.
 * @param key The metadata key, such as `x-tenant`.
 * @returns A parameter decorator.
 */
export const GrpcMetadata = (key?: string) => Parameter(GrpcParameter.Metadata, key);

@Injectable()
export class GrpcRequestResolver implements ParameterResolver<unknown> {
    resolve(context: GrpcContext) {
        return context.request;
    }
}
@Injectable()
export class GrpcStreamResolver implements ParameterResolver<AsyncIterable<unknown>> {
    resolve(context: GrpcContext) {
        // The default iterator of a readable stream destroys it when the loop ends, which would also close the response of a duplex call.
        return (context.call as Readable).iterator({ destroyOnReturn: false });
    }
}
@Injectable()
export class GrpcMetadataResolver implements ParameterResolver<MetadataValue | Record<string, MetadataValue | MetadataValue[]> | undefined> {
    resolve(context: GrpcContext, parameter: ParameterDefinition) {
        if (parameter.field !== undefined) return context.metadata.get(parameter.field.toLowerCase())[0];

        const values: Record<string, MetadataValue | MetadataValue[]> = {};
        for (const [key, value] of Object.entries(context.metadata.toJSON())) values[key] = value.length === 1 ? value[0] : value;
        return values;
    }
}
@Injectable()
export class GrpcCallResolver implements ParameterResolver<GrpcCall> {
    resolve(context: GrpcContext) {
        return context.call;
    }
}
@Injectable()
export class GrpcContextResolver implements ParameterResolver<GrpcContext> {
    resolve(context: GrpcContext) {
        return context;
    }
}
