import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { GrpcMetadata, GrpcRequest, GrpcStream } from '../implementations';
import { GrpcCall } from './grpc-call';
import { GrpcContext } from './grpc-context';
import { GrpcParameter } from './grpc-parameter';

describe('gRPC parameter decorators', () => {
    class Handler {
        unary(@GrpcRequest() _request: unknown, @GrpcMetadata('x-tenant') _tenant: string, @GrpcCall() _call: unknown, @GrpcContext() _context: unknown) {}
        streaming(@GrpcStream() _stream: unknown, @GrpcMetadata() _metadata: unknown) {}
    }

    it('stores the parameters of the handlers', () => {
        const parameters = (method: string) =>
            (Metadata.get<{ parameter: string; field?: string }[]>(MetadataKeys.PARAMETER, Handler, method) ?? [])
                .map(({ parameter, field }) => [parameter, field])
                .sort();
        expect(parameters('unary')).toEqual(
            [
                [GrpcParameter.Request, undefined],
                [GrpcParameter.Metadata, 'x-tenant'],
                [GrpcParameter.Call, undefined],
                [GrpcParameter.Context, undefined]
            ].sort()
        );
        expect(parameters('streaming')).toEqual(
            [
                [GrpcParameter.Stream, undefined],
                [GrpcParameter.Metadata, undefined]
            ].sort()
        );
    });
});
