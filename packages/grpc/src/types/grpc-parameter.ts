/**
 * Enumeration of the gRPC parameters that can be injected into handlers.
 */
export enum GrpcParameter {
    Request = 'grpc-request',
    Stream = 'grpc-stream',
    Metadata = 'grpc-metadata',
    Call = 'grpc-call',
    Context = 'grpc-context'
}
