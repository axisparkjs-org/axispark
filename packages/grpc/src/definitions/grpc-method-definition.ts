import { ClassType } from '@axisparkjs/common';
import { GrpcHandler } from './grpc-handler';

/**
 * A class representing the definition of a method of a gRPC service implemented by a handler.
 */
export class GrpcMethodDefinition {
    constructor(
        /** The class of the handler. */
        public readonly target: ClassType,
        /** The method of the handler. */
        public readonly propertyKey: string | symbol,
        /** The fully qualified name of the service, such as `users.v1.UserService`. */
        public readonly service: string,
        /** The name of the method in the service, such as `GetUser`. */
        public readonly name: string,
        /** The path of the method, such as `/users.v1.UserService/GetUser`. */
        public readonly path: string,
        /** Whether the client sends a stream of messages (client and bidirectional streaming). */
        public readonly requestStream: boolean,
        /** Whether the server sends a stream of messages (server and bidirectional streaming). */
        public readonly responseStream: boolean,
        /** The function that runs the calls through the execution engine. */
        public readonly handler: GrpcHandler
    ) {}
}
