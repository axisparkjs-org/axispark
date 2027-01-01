import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ApplicationLoader } from './application-loader';

describe('ApplicationLoader', () => {
    let project: string;
    const app = 'exports.app = { init: async () => {}, get: async () => {}, destroy: async () => {} };';

    beforeEach(async () => {
        project = await mkdtemp(path.join(os.tmpdir(), 'axispark-application-loader-'));
        await writeFile(path.join(project, 'package.json'), '{ "name": "project" }');
    });

    afterEach(async () => {
        await rm(project, { recursive: true, force: true });
    });

    it('loads the application by export name or default export', async () => {
        await writeFile(path.join(project, 'named.js'), app);
        await writeFile(path.join(project, 'default.js'), app.replace('exports.app =', 'exports.default ='));
        const loader = new ApplicationLoader(project);

        expect(typeof loader.load('named.js', 'app').init).toBe('function');
        expect(typeof loader.load('default.js', 'server').init).toBe('function');
    });

    it('fails when the entry does not exist or does not export an application', async () => {
        await writeFile(path.join(project, 'empty.js'), 'exports.app = { init() {} };');
        const loader = new ApplicationLoader(project);

        expect(() => loader.load('missing.js', 'app')).toThrow('The entry "missing.js" does not exist.');
        expect(() => loader.load('empty.js', 'app')).toThrow('"empty.js" does not export an AxiSpark.js application as "app" or as the default export.');
    });

    it('needs ts-node for a TypeScript entry', async () => {
        await writeFile(path.join(project, 'app.ts'), 'export const app = {};');

        expect(() => new ApplicationLoader(project).load('app.ts', 'app')).toThrow(
            /Cannot load "ts-node" from the project: .* Install ts-node in the project, or use the built JavaScript entry\./
        );
    });
});
