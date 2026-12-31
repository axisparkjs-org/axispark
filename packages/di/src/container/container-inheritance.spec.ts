import { Container } from './container';
import { Inject, Injectable } from '../decorators';
import { InjectionToken } from '../token';

const TOKEN = new InjectionToken<string>('TOKEN');

@Injectable()
class Clock {}

@Injectable()
class Base {
    constructor(@Inject(TOKEN) readonly value: unknown) {}
}

@Injectable()
class SameConstructor extends Base {}

@Injectable()
class OtherConstructor extends Base {
    constructor(readonly clock: Clock) {
        super('fixed');
    }
}

@Injectable()
class GrandChild extends OtherConstructor {}

describe('Container with subclasses', () => {
    const container = new Container();
    container.bind({ token: TOKEN, useValue: 'injected' });
    container.init();

    it('uses the tokens of the parent class when the subclass does not declare a constructor', async () => {
        expect((await container.resolve(SameConstructor)).value).toBe('injected');
    });

    it('does not use the tokens of the parent class in the constructor of the subclass', async () => {
        const instance = await container.resolve(OtherConstructor);

        expect(instance.clock).toBeInstanceOf(Clock);
        expect(instance.value).toBe('fixed');
    });

    it('does not use the tokens of a further parent when a class between them declares a constructor', async () => {
        expect((await container.resolve(GrandChild)).clock).toBeInstanceOf(Clock);
    });
});
