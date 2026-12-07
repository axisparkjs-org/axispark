import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Logger } from '@axisparkjs/logger';
import { FileSystemScanner } from './file-system-scanner';
import { InvalidManifestError } from './invalid-manifest-error';
import { ManifestGenerator } from './manifest-generator';
import { ManifestScanner } from './manifest-scanner';
import { MANIFEST_FILE_NAME } from './scanner-manifest';
import { ScannerOptions } from './scanner-options';

const FILES = [
    'app.js',
    'app.d.ts',
    'module.mjs',
    'common.cjs',
    'index.bootstrap.js',
    'app-express.js',
    'services/a.service.js',
    'services/a.service.spec.js',
    'services/deep/b.service.js',
    'scripts/seed.js',
    'scripts/deep/migrate.js',
    'tools/scripts/tool.js',
    'dist/old.js',
    'coverage/report.js',
    'node_modules/x/index.js',
    '.hidden/secret.js',
    '.dotfile.js'
];

describe('ManifestScanner', () => {
    let root: string;
    let manifestPath: string;

    const writeManifest = async () => writeFile(manifestPath, JSON.stringify(await new ManifestGenerator().generate(root)));

    beforeEach(async () => {
        root = await mkdtemp(path.join(os.tmpdir(), 'axispark-scanner-'));
        manifestPath = path.join(root, MANIFEST_FILE_NAME);
        for (const file of FILES) {
            await mkdir(path.dirname(path.join(root, file)), { recursive: true });
            await writeFile(path.join(root, file), '');
        }
        await writeManifest();
    });

    afterEach(() => rm(root, { recursive: true, force: true }));

    it('should import the files of the manifest with absolute paths', async () => {
        const importer = jest.fn().mockResolvedValue({});

        await new ManifestScanner(root, importer, { include: ['services/**/*.js'] }).scan();

        expect(importer.mock.calls.flat()).toEqual([path.join(root, 'services/a.service.js'), path.join(root, 'services/deep/b.service.js')]);
    });

    it.each<[string, ScannerOptions | undefined, number]>([
        ['the default options', undefined, 7],
        ['other extensions', { include: ['**/*.{js,mjs,cjs}'] }, 9],
        ['an included folder', { include: ['services/**'] }, 2],
        ['a file', { include: ['app.js'] }, 1],
        ['a path that starts with ./', { include: ['./services/*.js'] }, 1],
        ['hidden files', { include: ['.hidden/*.js', '.*.js'] }, 2],
        ['a negative include', { include: ['**/*.js', '!services/**'] }, 5],
        ['an extglob', { include: ['!(app).js', '@(services|tools)/**/*.js'] }, 4],
        ['an empty include', { include: [] }, 0],
        ['excluded globs', { exclude: ['**/scripts/**', '**/app-*.js'] }, 3],
        ['an excluded folder', { exclude: ['scripts'] }, 5],
        ['an excluded folder at any level', { exclude: ['**/scripts'] }, 4],
        ['an exclusion that ends with a glob', { exclude: ['script*'] }, 7],
        ['an excluded hidden file', { include: ['.hidden/*.js'], exclude: ['**/secret.js'] }, 0]
    ])('should select the same files as FileSystemScanner with %s', async (_, options, count) => {
        const fromManifest = jest.fn().mockResolvedValue({});
        const fromFileSystem = jest.fn().mockResolvedValue({});

        await new ManifestScanner(root, fromManifest, options).scan();
        await new FileSystemScanner(root, fromFileSystem, options).scan();

        const selected = fromManifest.mock.calls.flat();
        expect(selected).toEqual(
            fromFileSystem.mock.calls
                .flat()
                .map((file) => path.normalize(file))
                .sort()
        );
        expect(selected).toHaveLength(count);
    });

    it('should select the same files as FileSystemScanner with an absolute exclusion', async () => {
        const options = { exclude: [`${root}/services/**`] };
        const fromManifest = jest.fn().mockResolvedValue({});
        const fromFileSystem = jest.fn().mockResolvedValue({});

        await new ManifestScanner(root, fromManifest, options).scan();
        await new FileSystemScanner(root, fromFileSystem, options).scan();

        expect(fromManifest.mock.calls.flat()).toEqual(fromFileSystem.mock.calls.flat().sort());
        expect(fromManifest).toHaveBeenCalledTimes(5);
    });

    it('should not load the files created after the manifest', async () => {
        await writeFile(path.join(root, 'services/new.service.js'), '');
        const importer = jest.fn().mockResolvedValue({});

        await new ManifestScanner(root, importer).scan();

        expect(importer).not.toHaveBeenCalledWith(path.join(root, 'services/new.service.js'));
    });

    it('should read the manifest from another path', async () => {
        const other = path.join(root, 'other.json');
        await writeFile(other, JSON.stringify({ version: 1, files: ['app.js'] }));
        const importer = jest.fn().mockResolvedValue({});

        await new ManifestScanner(root, importer, {}, undefined, other).scan();

        expect(importer.mock.calls).toEqual([[path.join(root, 'app.js')]]);
    });

    it('should use the working directory and the default importer if none is provided', async () => {
        await writeFile(path.join(root, 'app.js'), 'globalThis.manifestScannerLoaded = true;');
        const cwd = jest.spyOn(process, 'cwd').mockReturnValue(root);

        try {
            await new ManifestScanner(undefined, undefined, { include: ['app.js'] }).scan();
        } finally {
            cwd.mockRestore();
        }

        expect((globalThis as any).manifestScannerLoaded).toBe(true);
    });

    it('should log the number of loaded files at debug level and each file at trace level', async () => {
        const child = { debug: jest.fn().mockResolvedValue(undefined), trace: jest.fn().mockResolvedValue(undefined) };
        const logger = { child: jest.fn().mockReturnValue(child) } as unknown as Logger;

        await new ManifestScanner(root, jest.fn(), { include: ['app.js'] }, logger).scan();

        const file = path.join(root, 'app.js');
        expect(logger.child).toHaveBeenCalledWith('Scanner');
        expect(child.debug).toHaveBeenCalledWith(`Loading 1 files from the manifest ${manifestPath}`, { root, files: 1, manifest: manifestPath });
        expect(child.trace.mock.calls).toEqual([[`Loading ${file}`, { file }]]);
    });

    it('should fail when a listed file no longer exists', async () => {
        const file = path.join(root, 'services/a.service.js');
        await rm(file);

        const error = await new ManifestScanner(root).scan().catch((error: unknown) => error);

        expect(error).toBeInstanceOf(InvalidManifestError);
        expect((error as Error).message).toContain(`the file "${file}" does not exist. Run "axispark build" again`);
    });

    it('should propagate the errors of an imported module', async () => {
        const error = new Error('import error');

        await expect(new ManifestScanner(root, jest.fn().mockRejectedValue(error)).scan()).rejects.toBe(error);
    });

    it('should fail when the manifest is missing', async () => {
        await rm(manifestPath);

        await expect(new ManifestScanner(root).scan()).rejects.toThrow(InvalidManifestError);
    });
});
