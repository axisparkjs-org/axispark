import { AxiSparkCore } from '@axisparkjs/core';
import { HttpRequest, VersionType } from '@axisparkjs/http';
import { app as appExpress } from '@axisparkjs/samples/versioning-with-headers/src/app-express';
import { app as appFastify } from '@axisparkjs/samples/versioning-with-headers/src/app-fastify';
import { E2eTestFactory } from './support/e2e-test-factory';

describe.each([
    { name: 'Express', app: appExpress },
    { name: 'Fastify', app: appFastify }
])('Versioning with a custom resolver ($name)', ({ app }) => {
    let axiSparkCore: AxiSparkCore;

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({ app });
        const resolver = (request: HttpRequest) => (request.query['v'] as string | undefined)?.replace('version-', '');
        Object.assign(axiSparkCore.used()[0].options as object, { versionOptions: { type: VersionType.Custom, resolver } });
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    afterAll(async () => {
        await axiSparkCore.destroy();
    });

    it.each([
        ['?v=version-2', 'This is a GET request example for version 2'],
        ['?v=version-3', 'This is a GET request example for version 3'],
        ['', 'All versions are supported for this GET request example']
    ])('should select the route of /versions%s', async (query, message) => {
        const response = await fetch(`${E2eTestFactory.url}/api/versions${query}`);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ message });
    });

    it.each(['?v=version-4', ''])('should reject a request to /versions/especial%s, without a route for its version', async (query) => {
        const response = await fetch(`${E2eTestFactory.url}/api/versions/especial${query}`);

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual(expect.objectContaining({ error: 'Invalid version requested for GET /api/versions/especial' }));
    });
});
