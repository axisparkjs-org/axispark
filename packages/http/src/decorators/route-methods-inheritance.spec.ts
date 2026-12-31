import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { Get, Post } from './route-methods';

describe('Route decorators on a subclass', () => {
    class Base {
        @Get('/first')
        first(): void {}

        @Get('/second')
        second(): void {}
    }

    class Child extends Base {
        @Get('/other')
        override first(): void {}

        @Post('/third')
        third(): void {}
    }

    const methods = (target: object) =>
        (Metadata.get<{ target: { name: string }; propertyKey: string }[]>(MetadataKeys.ROUTE, target) ?? []).map((x) => `${x.target.name}.${x.propertyKey}`);

    it('does not change the metadata of the parent class', () => {
        expect(methods(Base)).toEqual(['Base.first', 'Base.second']);
    });

    it('inherits the methods of the parent class, except the ones that it decorates again', () => {
        expect(methods(Child)).toEqual(['Base.second', 'Child.first', 'Child.third']);
    });
});
