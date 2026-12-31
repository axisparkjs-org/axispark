import { Container } from './container';
import { Injectable, InjectableToken } from '../decorators';
import { InjectionToken } from '../token';

const TOKEN = new InjectionToken('TOKEN');

@InjectableToken(TOKEN)
@Injectable()
class First {}

@InjectableToken(TOKEN)
@Injectable()
class Last {}

describe('Container.init()', () => {
    let container: Container;

    beforeEach(() => {
        container = new Container();
    });

    it('keeps the providers bound before to a token', async () => {
        container.bind({ token: TOKEN, useValue: 'mock' });
        container.init();

        expect(await container.resolve(TOKEN)).toBe('mock');
        expect(await container.resolve(First)).toBeInstanceOf(First);
    });

    it('keeps the providers bound before to a class', async () => {
        container.bind({ token: First, useValue: 'mock' });
        container.init();

        expect(await container.resolve(First)).toBe('mock');
    });

    it('binds the last class when several classes share a token', async () => {
        container.init();

        expect(await container.resolve(TOKEN)).toBeInstanceOf(Last);
    });
});
