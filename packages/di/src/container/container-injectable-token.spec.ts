import { Container } from './container';
import { Inject, Injectable, InjectableToken } from '../decorators';
import { InjectableScope } from '../decorators/injectable-scope';
import { InjectionToken } from '../token';
import { InjectableScopes } from '../types';

const SINGLETON = new InjectionToken<SingletonService>('SINGLETON');
const SCOPED = new InjectionToken<ScopedService>('SCOPED');
const TRANSIENT = new InjectionToken<TransientService>('TRANSIENT');

@InjectableToken(SINGLETON)
@Injectable()
class SingletonService {}

@InjectableToken(SCOPED)
@InjectableScope(InjectableScopes.Scoped)
@Injectable()
class ScopedService {}

@InjectableToken(TRANSIENT)
@InjectableScope(InjectableScopes.Transient)
@Injectable()
class TransientService {}

@Injectable()
class Consumer {
    constructor(
        @Inject(SINGLETON) readonly byToken: SingletonService,
        readonly byClass: SingletonService
    ) {}
}

describe('Container with @InjectableToken()', () => {
    let container: Container;

    beforeEach(() => {
        container = new Container();
        container.init();
    });

    it('resolves the token and the class of a singleton to the same instance', async () => {
        const byToken = await container.resolve(SINGLETON);

        expect(byToken).toBeInstanceOf(SingletonService);
        expect(await container.resolve(SingletonService)).toBe(byToken);
        expect(container.isSingleton(SINGLETON)).toBe(true);
    });

    it('creates a single instance when the token and the class are resolved at the same time', async () => {
        const { byToken, byClass } = await container.resolve(Consumer);

        expect(byToken).toBe(byClass);
    });

    it('resolves the token and the class of a scoped class to the same instance inside a scoped container', async () => {
        const scope = container.createScopedContainer();
        const byToken = await container.resolve(SCOPED, scope);

        expect(await container.resolve(ScopedService, scope)).toBe(byToken);
        expect(await container.resolve(SCOPED, container.createScopedContainer())).not.toBe(byToken);
    });

    it('keeps creating an instance per resolution of a transient class', async () => {
        const byToken = await container.resolve(TRANSIENT);

        expect(byToken).toBeInstanceOf(TransientService);
        expect(await container.resolve(TRANSIENT)).not.toBe(byToken);
    });
});
