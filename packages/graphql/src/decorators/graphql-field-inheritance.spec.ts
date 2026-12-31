import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { GraphQLField } from './graphql-field';

describe('@GraphQLField() on a subclass', () => {
    class Base {
        @GraphQLField('query')
        first(): void {}

        @GraphQLField('query')
        second(): void {}
    }

    class Child extends Base {
        @GraphQLField('query', 'other')
        override first(): void {}

        @GraphQLField('mutation')
        third(): void {}
    }

    const methods = (target: object) =>
        (Metadata.get<{ target: { name: string }; propertyKey: string }[]>(MetadataKeys.GRAPHQL_FIELD, target) ?? []).map(
            (x) => `${x.target.name}.${x.propertyKey}`
        );

    it('does not change the metadata of the parent class', () => {
        expect(methods(Base)).toEqual(['Base.first', 'Base.second']);
    });

    it('inherits the methods of the parent class, except the ones that it decorates again', () => {
        expect(methods(Child)).toEqual(['Base.second', 'Child.first', 'Child.third']);
    });
});
