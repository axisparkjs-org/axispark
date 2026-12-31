import { Secured } from '../../decorators';
import { AuthorizationError } from '../errors';
import { AuthorizationGuard } from './authorization-guard';

class Public {
    handle(): void {}
}

class Protected {
    @Secured({ policies: [] })
    handle(): void {}
}

describe('AuthorizationGuard', () => {
    const guard = new AuthorizationGuard();

    it('allows unprotected methods', async () => {
        await expect(guard.checkAuthorization({ target: Public, propertyKey: 'handle', authorized: false } as any)).resolves.toBeUndefined();
    });

    it('allows authorized secured methods', async () => {
        await expect(guard.checkAuthorization({ target: Protected, propertyKey: 'handle', authorized: true } as any)).resolves.toBeUndefined();
    });

    it('rejects unauthorized secured methods and includes decisions', async () => {
        const decisions = [{ policy: class DenyPolicy {}, authorized: false as const, reason: 'denied' }];

        await expect(
            guard.checkAuthorization({ target: Protected, propertyKey: 'handle', authorized: false, authorizationDecisions: decisions } as any)
        ).rejects.toBeInstanceOf(AuthorizationError);
        await expect(
            guard.checkAuthorization({ target: Protected, propertyKey: 'handle', authorized: false, authorizationDecisions: decisions } as any)
        ).rejects.toMatchObject({
            causes: decisions
        });
    });
});
