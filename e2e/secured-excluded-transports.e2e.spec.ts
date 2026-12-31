import { AxiSparkCore } from '@axisparkjs/core';
import { ExecutionTransport } from '@axisparkjs/engine';
import { SecurityPlugin } from '@axisparkjs/security';
import { app } from '@axisparkjs/samples/feel-secured/src/app';
import { E2eTestFactory } from './support/e2e-test-factory';

describe('Secured handlers of a transport without authentication', () => {
    let core: AxiSparkCore;
    const get = (path: string, token?: string) =>
        fetch(`${E2eTestFactory.url}/api/access/${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

    beforeAll(async () => {
        core = E2eTestFactory.create({ app });
        const options = core.used().find(({ type }) => type === SecurityPlugin)?.options as any;
        options.authenticator = { ...options.authenticator, transports: [ExecutionTransport.WebSocket] };
        await core.init();
        await core.run();
    });

    afterAll(async () => {
        await core.destroy();
    });

    it.each(['required', 'admin'])('rejects the secured route %s, with and without credentials', async (path) => {
        expect((await get(path)).status).toBe(401);
        expect((await get(path, 'alice-token')).status).toBe(401);
    });

    it('allows a public route, without an identity', async () => {
        const response = await get('identity', 'alice-token');

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ authenticated: false, principal: null });
    });
});
