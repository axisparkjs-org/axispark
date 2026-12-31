import { ClientDisconnectedError } from '@axisparkjs/engine';
import { GrpcCall } from './grpc-call';

/**
 * The signal of a gRPC call: it is aborted with a `ClientDisconnectedError` when the call is cancelled, because the client cancelled it,
 * closed the connection, or its deadline was exceeded.
 */
export class GrpcCallSignal {
    private readonly controller = new AbortController();

    /**
     * @param call The call of `@grpc/grpc-js`.
     */
    constructor(call: GrpcCall) {
        const abort = () => this.controller.abort(new ClientDisconnectedError('The client cancelled the gRPC call'));
        if (call.cancelled) abort();
        else (call as NodeJS.EventEmitter).once('cancelled', abort);
    }

    /**
     * The signal of the call.
     */
    get signal(): AbortSignal {
        return this.controller.signal;
    }
}
