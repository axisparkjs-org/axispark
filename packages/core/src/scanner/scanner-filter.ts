import path from 'node:path';
import picomatch, { Matcher } from 'picomatch';
import { ScannerOptions } from './scanner-options';
import { ScannerPatterns } from './scanner-patterns';

/**
 * Selects, without reading the file system, the same files as `fast-glob` with the patterns of a scanner. Each pattern is compiled once, when the filter is created.
 */
export class ScannerFilter {
    private readonly included: Matcher;
    private readonly excluded: Matcher;
    private readonly excludedAbsolute: Matcher;
    private readonly excludedFolder: Matcher;

    /**
     * Creates a new filter.
     * @param root The folder that the patterns are relative to.
     * @param options The options of the scanner.
     */
    public constructor(
        private readonly root: string,
        options: ScannerOptions = {}
    ) {
        const { include, exclude } = new ScannerPatterns(options);
        const positive = include.filter((pattern) => !this.isNegative(pattern));
        // As in fast-glob, an `include` pattern that starts with `!` is an exclusion.
        const negative = [...include.filter((pattern) => this.isNegative(pattern)), ...exclude].map((pattern) =>
            this.isNegative(pattern) ? pattern.slice(1) : pattern
        );
        const absolute = negative.filter((pattern) => path.isAbsolute(pattern));
        const relative = negative.filter((pattern) => !path.isAbsolute(pattern));

        this.included = picomatch(positive, { posix: true });
        // As in fast-glob, the exclusions also match hidden files, and they can be absolute paths.
        this.excluded = picomatch(relative, { posix: true, dot: true });
        this.excludedAbsolute = picomatch(absolute, { posix: true, dot: true });
        // As in fast-glob, an exclusion that names a folder, such as `scripts`, excludes everything in it.
        this.excludedFolder = picomatch(
            negative.filter((pattern) => this.canMatchFolder(pattern)),
            { posix: true }
        );
    }

    /**
     * Checks whether a file has to be loaded.
     * @param file The path of the file, relative to the root and with `/` separators.
     * @returns `true` if the file matches the `include` patterns and none of the exclusions.
     */
    public matches(file: string): boolean {
        return (
            this.included(file) &&
            !this.excluded(file) &&
            !this.excludedAbsolute(path.resolve(this.root, file).replaceAll('\\', '/')) &&
            !this.parentFolders(file).some((folder) => this.excludedFolder(folder))
        );
    }

    private isNegative(pattern: string): boolean {
        return pattern.startsWith('!') && pattern[1] !== '(';
    }

    private canMatchFolder(pattern: string): boolean {
        return pattern.endsWith('/**') || !/[*?[\](){}!\\]/.test(path.posix.basename(pattern));
    }

    private parentFolders(file: string): string[] {
        const segments = file.split('/').slice(0, -1);
        return segments.map((_, index) => segments.slice(0, index + 1).join('/'));
    }
}
