import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { MANIFEST_FILE_NAME, ManifestGenerator } from '@axisparkjs/core';

/** Writes the module manifest of a built application. */
export class ManifestWriter {
    private readonly manifestPath: string;

    /**
     * Creates the writer of an application.
     * @param outDir The output folder, that is, the `basePath` of the built application.
     */
    constructor(private readonly outDir: string) {
        this.manifestPath = path.join(outDir, MANIFEST_FILE_NAME);
    }

    /**
     * Generates the manifest and writes it in the output folder.
     * @returns The number of modules in the manifest.
     */
    public async write(): Promise<number> {
        const { name, version } = JSON.parse(await readFile(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
        const manifest = await new ManifestGenerator(`${name}@${version}`).generate(this.outDir);
        await writeFile(this.manifestPath, JSON.stringify(manifest, null, 4) + '\n');
        return manifest.files.length;
    }

    /** Removes the manifest of a previous build, if there is one, so the application does not start from an outdated list of modules. */
    public async remove(): Promise<void> {
        await rm(this.manifestPath, { force: true });
    }
}
