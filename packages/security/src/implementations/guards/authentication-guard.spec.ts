import { Secured } from '../../decorators';
import { AuthenticationError } from '../errors';
import { AuthenticationGuard } from './authentication-guard';

class Public {
    handle(): void {}
}

class Protected {
    @Secured({ policies: [] })
    handle(): void {}
}

describe('AuthenticationGuard', () => {
    const guard = new AuthenticationGuard();

    it('allows unprotected methods', async () => {
        await expect(guard.checkAuthentication({ target: Public, propertyKey: 'handle', authenticated: false } as any)).resolves.toBeUndefined();
    });

    it('allows authenticated secured methods', async () => {
        await expect(guard.checkAuthentication({ target: Protected, propertyKey: 'handle', authenticated: true } as any)).resolves.toBeUndefined();
    });

    it('rejects unauthenticated secured methods', async () => {
        await expect(guard.checkAuthentication({ target: Protected, propertyKey: 'handle', authenticated: false } as any)).rejects.toBeInstanceOf(
            AuthenticationError
        );
    });
});
