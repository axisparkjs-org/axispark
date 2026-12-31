import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { GrpcMethod } from './grpc-method';

describe('@GrpcMethod() on a subclass', () => {
    class Base {
        @GrpcMethod()
        first(): void {}

        @GrpcMethod()
        second(): void {}
    }

    class Child extends Base {
        @GrpcMethod('Other')
        override first(): void {}

        @GrpcMethod()
        third(): void {}
    }

    const methods = (target: object) =>
        (Metadata.get<{ target: { name: string }; propertyKey: string }[]>(MetadataKeys.GRPC_METHOD, target) ?? []).map(
            (x) => `${x.target.name}.${x.propertyKey}`
        );

    it('does not change the metadata of the parent class', () => {
        expect(methods(Base)).toEqual(['Base.first', 'Base.second']);
    });

    it('inherits the methods of the parent class, except the ones that it decorates again', () => {
        expect(methods(Child)).toEqual(['Base.second', 'Child.first', 'Child.third']);
    });
});
