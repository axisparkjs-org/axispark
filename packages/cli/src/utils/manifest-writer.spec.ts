import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ManifestWriter } from './manifest-writer';

describe('ManifestWriter', () => {
    let outDir: string;

    beforeEach(async () => {
        outDir = await mkdtemp(path.join(os.tmpdir(), 'axispark-cli-manifest-'));
        await writeFile(path.join(outDir, 'b.js'), '');
        await writeFile(path.join(outDir, 'a.js'), '');
    });

    afterEach(() => rm(outDir, { recursive: true, force: true }));

    it('writes the manifest in the output folder and returns its number of modules', async () => {
        const { version } = JSON.parse(await readFile(path.join(__dirname, '../../package.json'), 'utf8'));

        await expect(new ManifestWriter(outDir).write()).resolves.toBe(2);

        expect(JSON.parse(await readFile(path.join(outDir, 'axispark.manifest.json'), 'utf8'))).toEqual({
            version: 1,
            generatedAt: expect.any(String),
            generator: `@axisparkjs/cli@${version}`,
            files: ['a.js', 'b.js']
        });
    });

    it('removes the manifest, if there is one', async () => {
        await new ManifestWriter(outDir).write();

        await new ManifestWriter(outDir).remove();
        await new ManifestWriter(outDir).remove();

        expect(await readdir(outDir)).toEqual(['a.js', 'b.js']);
    });
});
