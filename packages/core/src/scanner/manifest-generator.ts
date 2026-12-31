import { MANIFEST_VERSION, ScannerManifest } from './scanner-manifest';

/**
 * Generates the module manifest of a built application. It is used by `axispark build`.
 *
 * ```typescript
 * const manifest = await new ManifestGenerator().generate('dist');
 * ```
 */
export class ManifestGenerator {
    /**
     * Creates a new generator.
     * @param generator The package that generates the manifests, written in them.
     */
    public constructor(private readonly generator = '@axisparkjs/core') {}

    /**
     * Generates a manifest with every candidate module of an output folder. It does not write the file.
     * @param outDir The output folder, that is, the `basePath` of the built application.
     * @returns The manifest.
     */
    public async generate(outDir: string): Promise<ScannerManifest> {
        return { version: MANIFEST_VERSION, generatedAt: new Date().toISOString(), generator: this.generator, files: await this.findModules(outDir) };
    }

    private async findModules(outDir: string): Promise<string[]> {
        // Loaded on demand, so the applications that start from a manifest do not pay for it.
        const { default: fg } = await import('fast-glob');
        // The hidden files are listed too, because an `include` pattern can select them.
        const files = await fg('**/*.{js,mjs,cjs}', { cwd: outDir, ignore: ['**/node_modules/**'], dot: true });
        return files.sort();
    }
}
