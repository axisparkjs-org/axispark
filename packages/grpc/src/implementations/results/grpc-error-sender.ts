import { GrpcContext } from '../../types';
import { GrpcError } from '../errors';
import { GrpcMetadataBuilder } from './grpc-metadata-builder';

/**
 * A static class that answers a gRPC call with the status of an error: through the callback of unary and client streaming calls, or by
 * emitting the error on the stream of server and bidirectional streaming calls. Its metadata is sent as trailers.
 */
export class GrpcErrorSenderStatic {
    /**
     * Answers the call of the context with the error, and stores the response in the context. Cancelled calls are not answered.
     * @param context The context of the call.
     * @param error The error to send.
     */
    public send(context: GrpcContext, error: GrpcError): void {
        context.response = { code: error.code, message: error.message };
        if (context.call.cancelled) return;

        const statusObject = { code: error.code, details: error.message, metadata: GrpcMetadataBuilder.build(error.metadata) };
        if (context.callback) context.callback(statusObject);
        else context.call.emit('error', statusObject);
    }
}

/**
 * A singleton instance of GrpcErrorSenderStatic.
 */
export const GrpcErrorSender = new GrpcErrorSenderStatic();
