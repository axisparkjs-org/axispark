import { DEFAULT_SCANNER_EXCLUDE, DEFAULT_SCANNER_INCLUDE, ScannerPatterns } from './scanner-patterns';

describe('ScannerPatterns', () => {
    it('should return the default patterns without options', () => {
        expect(new ScannerPatterns()).toEqual({ include: DEFAULT_SCANNER_INCLUDE, exclude: DEFAULT_SCANNER_EXCLUDE });
    });

    it('should replace the include patterns and add the exclude patterns', () => {
        expect(new ScannerPatterns({ include: ['a/**'], exclude: ['b/**'] })).toEqual({
            include: ['a/**'],
            exclude: [...DEFAULT_SCANNER_EXCLUDE, 'b/**']
        });
    });
});
