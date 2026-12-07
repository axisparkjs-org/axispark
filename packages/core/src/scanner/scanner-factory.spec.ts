import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileSystemScanner } from './file-system-scanner';
import { ManifestScanner } from './manifest-scanner';
import { NullScanner } from './null-scanner';
import { ScannerFactory, SCANNER_ENV_VARIABLE } from './scanner-factory';
import { MANIFEST_FILE_NAME } from './scanner-manifest';

describe('ScannerFactory', () => {
    const previous = process.env[SCANNER_ENV_VARIABLE];
    let basePath: string;

    const addManifest = () => writeFileSync(path.join(basePath, MANIFEST_FILE_NAME), '{}');

    beforeEach(() => {
        delete process.env[SCANNER_ENV_VARIABLE];
        basePath = mkdtempSync(path.join(os.tmpdir(), 'axispark-create-scanner-'));
    });

    afterEach(() => rmSync(basePath, { recursive: true, force: true }));

    afterAll(() => {
        if (previous === undefined) delete process.env[SCANNER_ENV_VARIABLE];
        else process.env[SCANNER_ENV_VARIABLE] = previous;
    });

    it.each([undefined, 'auto'] as const)('should use the manifest only when it exists with the scanner %s', (scanner) => {
        expect(ScannerFactory.create({ basePath }, { scanner })).toBeInstanceOf(FileSystemScanner);

        addManifest();

        expect(ScannerFactory.create({ basePath }, { scanner })).toBeInstanceOf(ManifestScanner);
    });

    it('should look for the manifest in the working directory without a basePath', () => {
        addManifest();
        const cwd = jest.spyOn(process, 'cwd').mockReturnValue(basePath);

        expect(ScannerFactory.create({})).toBeInstanceOf(ManifestScanner);

        cwd.mockRestore();
    });

    it('should force the scanner of the private configuration', () => {
        expect(ScannerFactory.create({ basePath }, { scanner: 'manifest' })).toBeInstanceOf(ManifestScanner);

        addManifest();

        expect(ScannerFactory.create({ basePath }, { scanner: 'file-system' })).toBeInstanceOf(FileSystemScanner);
        expect(ScannerFactory.create({ basePath }, { scanner: 'null' })).toBeInstanceOf(NullScanner);
    });

    it('should force the scanner of the environment variable', () => {
        addManifest();

        process.env[SCANNER_ENV_VARIABLE] = 'file-system';
        expect(ScannerFactory.create({ basePath })).toBeInstanceOf(FileSystemScanner);

        process.env[SCANNER_ENV_VARIABLE] = 'null';
        expect(ScannerFactory.create({ basePath })).toBeInstanceOf(NullScanner);

        process.env[SCANNER_ENV_VARIABLE] = '';
        expect(ScannerFactory.create({ basePath })).toBeInstanceOf(ManifestScanner);
    });

    it('should ignore the environment variable when the private configuration forces a scanner', () => {
        process.env[SCANNER_ENV_VARIABLE] = 'file-system';

        expect(ScannerFactory.create({ basePath }, { scanner: 'null' })).toBeInstanceOf(NullScanner);
    });

    it('should reject an unknown value of the environment variable', () => {
        process.env[SCANNER_ENV_VARIABLE] = 'disk';

        expect(() => ScannerFactory.create({ basePath })).toThrow('Invalid value "disk" in AXISPARK_SCANNER. Use one of: auto, file-system, manifest, null.');
    });
});
