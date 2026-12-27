import { Check, Context, ExecutionTransport, Guard, Use } from '@axisparkjs/engine';
import { GrpcContext, GrpcMethod, GrpcService, GrpcUnauthenticatedError } from '@axisparkjs/grpc';
import { Controller, Get } from '@axisparkjs/http';

/** A guard of the gRPC calls only: the HTTP requests of the same class do not run it. */
@Guard({ transport: ExecutionTransport.Grpc, global: false })
export class GrpcTokenGuard {
    @Check()
    check(@Context() context: GrpcContext) {
        if (context.metadata.get('authorization')[0] !== 'Bearer secret') throw new GrpcUnauthenticatedError('Missing or invalid token');
    }
}

/** A class that is an HTTP controller and a gRPC service at the same time. */
@Controller('/greetings')
@GrpcService('users.v1.GreeterService')
@Use(GrpcTokenGuard)
export class Greeter {
    @Get('/')
    @GrpcMethod()
    greet() {
        return { message: 'Hello!' };
    }
}
