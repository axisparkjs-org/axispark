const swcJest = require('@swc/jest');

/* The code that SWC generates for the exports of a module: a getter for each export, at the start of a line. */
const EXPORT_GETTERS = /^(?=_export\(exports, \{|Object\.defineProperty\(exports, "(?!__esModule")[^"]+", \{)/gm;

/**
 * Compiles the files with `@swc/jest` and excludes the getters of the exports from the coverage. Their source maps point to the exported
 * declarations, so an export that no test imports was reported as an uncovered line, although the code of the declaration was covered.
 */
class SwcTransformer {
    constructor(options) {
        this.transformer = swcJest.createTransformer(options);
        this.canInstrument = this.transformer.canInstrument;
        // Jest calls these methods without their instance when it collects the coverage of the files without tests.
        this.getCacheKey = this.transformer.getCacheKey;
        this.process = this.process.bind(this);
        this.processAsync = this.processAsync.bind(this);
    }

    process(...args) {
        return this.ignoreExports(this.transformer.process(...args));
    }

    async processAsync(...args) {
        return this.ignoreExports(await this.transformer.processAsync(...args));
    }

    ignoreExports(result) {
        return { ...result, code: result.code.replace(EXPORT_GETTERS, '/* istanbul ignore next */ ') };
    }
}

module.exports = { createTransformer: (options) => new SwcTransformer(options) };
