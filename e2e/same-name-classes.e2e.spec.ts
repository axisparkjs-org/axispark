import { AxiSparkCore } from '@axisparkjs/core';
import { app } from '@axisparkjs/samples/same-name-classes/src/app';
import { E2eTestFactory } from './support/e2e-test-factory';

describe('Same Name Classes App', () => {
    let axiSparkCore: AxiSparkCore;

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({
            app
        });
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    afterAll(async () => {
        await axiSparkCore.destroy();
    });

    it('should inject the v1 UserService into the v1 UserController', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/v1/users/1`);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ version: 'v1', user: { id: '1', name: 'Ada' } });
    });

    it('should inject the v2 UserService into the v2 UserController', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/v2/users/1`);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ version: 'v2', user: { id: '1', firstName: 'Ada', lastName: 'Lovelace' } });
    });
});
