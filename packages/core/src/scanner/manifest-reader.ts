import { readFile } from 'node:fs/promises';
import { InvalidManifestError } from './invalid-manifest-error';
import { MANIFEST_VERSION, ScannerManifest } from './scanner-manifest';

/**
 * Reads and validates the module manifest of a built application.
 */
export class ManifestReader {
    /**
     * Creates a new reader.
     * @param manifestPath The path of the manifest.
     */
    public constructor(private readonly manifestPath: string) {}

    /**
     * Reads the manifest.
     * @returns The manifest.
     * @throws InvalidManifestError when the manifest is missing, is not valid or has an unknown version.
     */
    public async read(): Promise<ScannerManifest> {
        const manifest = this.parse(await this.readContent());

        if (manifest?.version !== MANIFEST_VERSION) throw this.error(`the version ${manifest?.version} is not supported`);
        if (!Array.isArray(manifest.files) || !manifest.files.every((file) => typeof file === 'string')) {
            throw this.error('"files" must be a list of paths');
        }
        return manifest as ScannerManifest;
    }

    private async readContent(): Promise<string> {
        try {
            return await readFile(this.manifestPath, 'utf8');
        } catch (error) {
            throw this.error('the file can not be read', error);
        }
    }

    private parse(content: string): Partial<ScannerManifest> | null {
        try {
            return JSON.parse(content);
        } catch (error) {
            throw this.error('it is not valid JSON', error);
        }
    }

    private error(reason: string, cause?: unknown): InvalidManifestError {
        return new InvalidManifestError(this.manifestPath, reason, { cause });
    }
}
