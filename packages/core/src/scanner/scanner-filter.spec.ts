import { ScannerFilter } from './scanner-filter';
import { ScannerOptions } from './scanner-options';

describe('ScannerFilter', () => {
    const files = ['app.js', 'app.mjs', 'index.bootstrap.js', 'app.spec.js', '.hidden/a.js', 'dist/a.js', 'node_modules/a/index.js', 'services/a.service.js'];

    const select = (options?: ScannerOptions) => {
        const filter = new ScannerFilter('/project', options);
        return files.filter((file) => filter.matches(file));
    };

    it('should apply the default patterns', () => {
        expect(select()).toEqual(['app.js', 'services/a.service.js']);
    });

    it('should apply the include and exclude options', () => {
        expect(select({ include: ['**/*.{js,mjs}'], exclude: ['services/**'] })).toEqual(['app.js', 'app.mjs']);
    });

    it('should select nothing with an empty include', () => {
        expect(select({ include: [] })).toEqual([]);
    });
});
