/**
 * An error thrown when the gRPC services declared in the application do not match the protos, for example when a method does not exist in
 * its service, or two methods implement the same one. It is thrown when the plugin is registered, so the application fails at startup.
 */
export class GrpcDefinitionError extends Error {
    public constructor(message: string) {
        super(message);
        this.name = this.constructor.name;
    }
}
