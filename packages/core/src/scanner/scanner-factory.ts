import { existsSync } from 'node:fs';
import path from 'node:path';
import { Factory } from '@axisparkjs/common';
import { Logger } from '@axisparkjs/logger';
import type { AxiSparkConfig } from '../axispark/axispark-config';
import type { AxiSparkPrivateConfig } from '../axispark/axispark-private-config';
import { FileSystemScanner } from './file-system-scanner';
import { ManifestScanner } from './manifest-scanner';
import { NullScanner } from './null-scanner';
import { Scanner } from './scanner';
import { MANIFEST_FILE_NAME } from './scanner-manifest';
import { ScannerType } from './scanner-type';

/**
 * The environment variable that forces the scanner of an application, for example to debug a built application with a stale manifest (`AXISPARK_SCANNER=file-system`). It is only read when the private configuration does not force a scanner.
 */
export const SCANNER_ENV_VARIABLE = 'AXISPARK_SCANNER';

const SCANNER_TYPES: readonly string[] = ['auto', 'file-system', 'manifest', 'null'] satisfies ScannerType[];

/**
 * Static factory class for creating the scanner of an application. This class implements the Factory interface.
 */
export class ScannerFactoryStatic implements Factory<Scanner> {
    /**
     * Creates the scanner of an application.
     * @param config The configuration of the application, with its `basePath` and the `include` and `exclude` patterns.
     * @param privateConfig The private configuration of the application, with the type of scanner.
     * @param logger The logger of the application.
     * @returns The scanner.
     */
    public create(config: Pick<AxiSparkConfig, 'basePath' | 'scanner'>, privateConfig: AxiSparkPrivateConfig = {}, logger?: Logger): Scanner {
        switch (this.resolveType(config.basePath, privateConfig.scanner)) {
            case 'null':
                return new NullScanner();
            case 'manifest':
                return new ManifestScanner(config.basePath, undefined, config.scanner, logger);
            default:
                return new FileSystemScanner(config.basePath, undefined, config.scanner, logger);
        }
    }

    private resolveType(basePath = process.cwd(), type: ScannerType = 'auto'): ScannerType {
        const resolved = type === 'auto' ? process.env[SCANNER_ENV_VARIABLE] || 'auto' : type;
        if (!SCANNER_TYPES.includes(resolved)) {
            throw new Error(`Invalid value "${resolved}" in ${SCANNER_ENV_VARIABLE}. Use one of: ${SCANNER_TYPES.join(', ')}.`);
        }
        if (resolved !== 'auto') return resolved as ScannerType;
        return existsSync(path.join(basePath, MANIFEST_FILE_NAME)) ? 'manifest' : 'file-system';
    }
}

/**
 * A static factory for creating the scanner of an application, selected by its private configuration, the `AXISPARK_SCANNER` environment variable and the presence of a module manifest.
 */
export const ScannerFactory = new ScannerFactoryStatic();
