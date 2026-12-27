import { fromJSON, PackageDefinition } from '@grpc/proto-loader';
import { parse } from 'protobufjs';

/**
 * The `grpc.health.v1` proto of the gRPC health checking protocol, bundled with the package.
 * @see https://github.com/grpc/grpc/blob/master/doc/health-checking.md
 */
const HEALTH_PROTO = `
syntax = "proto3";
package grpc.health.v1;

message HealthCheckRequest {
    string service = 1;
}

message HealthCheckResponse {
    enum ServingStatus {
        UNKNOWN = 0;
        SERVING = 1;
        NOT_SERVING = 2;
        SERVICE_UNKNOWN = 3;
    }
    ServingStatus status = 1;
}

service Health {
    rpc Check(HealthCheckRequest) returns (HealthCheckResponse);
    rpc Watch(HealthCheckRequest) returns (stream HealthCheckResponse);
}
`;

/**
 * A static class with the package definition of the `grpc.health.v1.Health` service.
 */
export class GrpcHealthProto {
    /** The fully qualified name of the health service. */
    public static readonly SERVICE = 'grpc.health.v1.Health';

    private static definition?: PackageDefinition;

    /**
     * The package definition of the health service, loaded the first time it is used.
     */
    public static get packageDefinition(): PackageDefinition {
        this.definition ??= fromJSON(parse(HEALTH_PROTO, { keepCase: true }).root.toJSON(), { keepCase: true, enums: String, defaults: true });
        return this.definition;
    }
}
