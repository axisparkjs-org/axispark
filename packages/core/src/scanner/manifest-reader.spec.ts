import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { InvalidManifestError } from './invalid-manifest-error';
import { ManifestReader } from './manifest-reader';
import { MANIFEST_FILE_NAME } from './scanner-manifest';

describe('ManifestReader', () => {
    let root: string;

    beforeEach(async () => {
        root = await mkdtemp(path.join(os.tmpdir(), 'axispark-manifest-'));
    });

    afterEach(() => rm(root, { recursive: true, force: true }));

    const write = async (content: string) => {
        const file = path.join(root, MANIFEST_FILE_NAME);
        await writeFile(file, content);
        return file;
    };

    it('should read a valid manifest', async () => {
        const manifest = { version: 1, generatedAt: '2026-12-07T15:30:00.000Z', generator: 'test', files: ['a.js'] };

        expect(await new ManifestReader(await write(JSON.stringify(manifest))).read()).toEqual(manifest);
    });

    it.each([
        ['invalid JSON', '{', 'it is not valid JSON'],
        ['null', 'null', 'the version undefined is not supported'],
        ['an unknown version', '{ "version": 2, "files": [] }', 'the version 2 is not supported'],
        ['no files', '{ "version": 1 }', '"files" must be a list of paths'],
        ['invalid files', '{ "version": 1, "files": [1] }', '"files" must be a list of paths']
    ])('should reject a manifest with %s', async (_, content, reason) => {
        const file = await write(content);

        const error = await new ManifestReader(file).read().catch((error: unknown) => error);

        expect(error).toBeInstanceOf(InvalidManifestError);
        expect((error as Error).message).toBe(`Invalid module manifest "${file}": ${reason}. Run "axispark build" again to generate it.`);
    });

    it('should reject a missing manifest', async () => {
        await expect(new ManifestReader(path.join(root, MANIFEST_FILE_NAME)).read()).rejects.toThrow('the file can not be read. Run "axispark build" again');
    });
});
