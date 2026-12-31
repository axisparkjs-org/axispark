import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { WebSocketEvent } from './websocket-event';

describe('@WebSocketEvent() on a subclass', () => {
    class Base {
        @WebSocketEvent('first')
        first(): void {}

        @WebSocketEvent('second')
        second(): void {}
    }

    class Child extends Base {
        @WebSocketEvent('other')
        override first(): void {}

        @WebSocketEvent('third')
        third(): void {}
    }

    const methods = (target: object) =>
        (Metadata.get<{ target: { name: string }; propertyKey: string }[]>(MetadataKeys.WEBSOCKET_EVENT, target) ?? []).map(
            (x) => `${x.target.name}.${x.propertyKey}`
        );

    it('does not change the metadata of the parent class', () => {
        expect(methods(Base)).toEqual(['Base.first', 'Base.second']);
    });

    it('inherits the methods of the parent class, except the ones that it decorates again', () => {
        expect(methods(Child)).toEqual(['Base.second', 'Child.first', 'Child.third']);
    });
});
