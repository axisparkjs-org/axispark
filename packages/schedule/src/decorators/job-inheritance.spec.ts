import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { Cron, Interval } from './job';

describe('Job decorators on a subclass', () => {
    class Base {
        @Interval(10)
        first(): void {}

        @Interval(20)
        second(): void {}
    }

    class Child extends Base {
        @Cron('* * * * *')
        override first(): void {}

        @Interval(30)
        third(): void {}
    }

    const methods = (target: object) =>
        (Metadata.get<{ target: { name: string }; propertyKey: string }[]>(MetadataKeys.JOB, target) ?? []).map((x) => `${x.target.name}.${x.propertyKey}`);

    it('does not change the metadata of the parent class', () => {
        expect(methods(Base)).toEqual(['Base.first', 'Base.second']);
    });

    it('inherits the methods of the parent class, except the ones that it decorates again', () => {
        expect(methods(Child)).toEqual(['Base.second', 'Child.first', 'Child.third']);
    });
});
