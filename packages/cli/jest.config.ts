import baseConfig from '../../jest.config.js';

// The CLI loads @axisparkjs/openapi from the project of the user, so the specs must resolve it from there and not from the sources.
const { '^@axisparkjs/openapi$': _openapi, ...moduleNameMapper } = baseConfig.moduleNameMapper;

export const config = {
    ...baseConfig,
    moduleNameMapper,
    collectCoverageFrom: ['src/**/*.{ts,js}'],
    setupFiles: ['<rootDir>../../jest.setup.ts']
};
export default config;
