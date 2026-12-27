import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { GrpcMethod } from './grpc-method';
import { GrpcService } from './grpc-service';

describe('gRPC decorators', () => {
    @GrpcService('users.v1.UserService')
    class UserGrpcService {
        @GrpcMethod()
        getUser() {}

        @GrpcMethod('ListUsers')
        list() {}

        @GrpcMethod()
        upload_large_file() {}
    }

    it('stores the service name and makes the class injectable', () => {
        expect(Metadata.get(MetadataKeys.GRPC_SERVICE, UserGrpcService)).toEqual({ target: UserGrpcService, name: 'users.v1.UserService' });
        expect(Metadata.get(MetadataKeys.INJECTABLE, UserGrpcService)).toBeDefined();
    });

    it('stores the methods in the class and in each method, defaulting the name to the PascalCase of the property', () => {
        expect(Metadata.get<any[]>(MetadataKeys.GRPC_METHOD, UserGrpcService)?.map((method) => method.name)).toEqual([
            'GetUser',
            'ListUsers',
            'UploadLargeFile'
        ]);
        expect(Metadata.get(MetadataKeys.GRPC_METHOD, UserGrpcService, 'list')).toEqual({ target: UserGrpcService, propertyKey: 'list', name: 'ListUsers' });
    });
});
