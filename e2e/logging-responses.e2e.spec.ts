import { AxiSparkCore } from '@axisparkjs/core';
import { HTTP_LOGGER } from '@axisparkjs/http';
import { Logger } from '@axisparkjs/logger';
import { app as appExpress } from '@axisparkjs/samples/versioning-and-timeouts/src/app-express';
import { app as appFastify } from '@axisparkjs/samples/versioning-and-timeouts/src/app-fastify';
import { E2eTestFactory } from './support/e2e-test-factory';

describe.each([
    { name: 'Express', app: appExpress },
    { name: 'Fastify', app: appFastify }
])('Log of the HTTP responses ($name)', ({ app }) => {
    let axiSparkCore: AxiSparkCore;
    let info: jest.SpyInstance;

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({ app });
        Object.assign(axiSparkCore.used()[0].options as object, { logHttpResponses: true });
        await axiSparkCore.init();
        await axiSparkCore.run();
        info = jest.spyOn(await axiSparkCore.get<Logger>(HTTP_LOGGER), 'info');
    });

    afterAll(async () => {
        info.mockRestore();
        await axiSparkCore.destroy();
    });

    it.each([
        ['a successful response', 'v1/timeouts/no-timeout', 200],
        ['an error', 'v4/versions', 400],
        ['a timeout', 'v1/timeouts/throw-timeout', 408]
    ])('should log the final status code of %s', async (_case, path, status) => {
        const response = await fetch(`${E2eTestFactory.url}/api/${path}`);
        await response.text();

        expect(response.status).toBe(status);
        // The log is written after the response is sent.
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(info).toHaveBeenCalledWith(`HTTP Response: ${status} /api/${path}`);
    });
});
