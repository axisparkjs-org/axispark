import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ManifestGenerator } from './manifest-generator';

describe('ManifestGenerator', () => {
    let root: string;

    beforeEach(async () => {
        root = await mkdtemp(path.join(os.tmpdir(), 'axispark-manifest-'));
    });

    afterEach(() => rm(root, { recursive: true, force: true }));

    it('should list every candidate module with sorted relative paths', async () => {
        const files = ['z.js', 'a.mjs', 'b.cjs', 'a.d.ts', 'a.js.map', 'data.json', 'services/a.service.js', 'index.bootstrap.js', 'node_modules/x/index.js'];
        for (const file of files) {
            await mkdir(path.dirname(path.join(root, file)), { recursive: true });
            await writeFile(path.join(root, file), '');
        }

        const manifest = await new ManifestGenerator('@axisparkjs/cli@1.0.0').generate(root);

        expect(manifest).toEqual({
            version: 1,
            generatedAt: expect.any(String),
            generator: '@axisparkjs/cli@1.0.0',
            files: ['a.mjs', 'b.cjs', 'index.bootstrap.js', 'services/a.service.js', 'z.js']
        });
        expect(new Date(manifest.generatedAt).toISOString()).toBe(manifest.generatedAt);
    });

    it('should use core as the default generator', async () => {
        expect(await new ManifestGenerator().generate(root)).toMatchObject({ generator: '@axisparkjs/core', files: [] });
    });
});
