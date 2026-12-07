import { ScannerOptions } from './scanner-options';

/**
 * The glob patterns of the files loaded by default by the scanners.
 */
export const DEFAULT_SCANNER_INCLUDE: readonly string[] = ['**/*.{js,ts}'];

/**
 * The glob patterns of the files always ignored by the scanners. The `exclude` option adds patterns to this list.
 */
export const DEFAULT_SCANNER_EXCLUDE: readonly string[] = [
    '**/node_modules/**',
    '**/dist/**',
    '**/coverage/**',
    '**/*.d.ts',
    '**/*.bootstrap.{js,ts}',
    '**/*.spec.{js,ts}',
    '**/*.test.{js,ts}'
];

/**
 * The glob patterns of a scanner: its options with the default patterns applied. Every scanner uses them, so they all load the same files.
 */
export class ScannerPatterns {
    /**
     * The glob patterns of the files to load.
     */
    public readonly include: string[];

    /**
     * The glob patterns of the files to ignore.
     */
    public readonly exclude: string[];

    /**
     * Creates the patterns of a scanner.
     * @param options The options of the scanner.
     */
    public constructor(options: ScannerOptions = {}) {
        this.include = [...(options.include ?? DEFAULT_SCANNER_INCLUDE)];
        this.exclude = [...DEFAULT_SCANNER_EXCLUDE, ...(options.exclude ?? [])];
    }
}
