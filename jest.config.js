const fs = require('fs');
const path = require('path');

const root = __dirname;
const packagesDir = path.join(root, 'packages');

const { ...swcrc } = JSON.parse(fs.readFileSync(path.join(root, '.swcrc'), 'utf8'));

const swcJestOptions = {
    ...swcrc,
    swcrc: false,
    sourceMaps: 'inline',
    module: { type: 'commonjs' }
};

const moduleNameMapper = Object.fromEntries(
    fs
        .readdirSync(packagesDir)
        .filter((name) => fs.existsSync(path.join(packagesDir, name, 'src')))
        .flatMap((name) => [
            [`^@axisparkjs/${name}$`, path.join(packagesDir, name, 'src')],
            [`^@axisparkjs/${name}/(.*)$`, path.join(packagesDir, name, 'src', '$1')]
        ])
);

const config = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    moduleDirectories: ['node_modules'],
    transform: {
        '^.+\\.(t|j)sx?$': [path.join(root, 'jest.swc-transformer.js'), swcJestOptions]
    },
    collectCoverage: true,
    coverageThreshold: {
        global: {
            branches: 95,
            functions: 95,
            lines: 95,
            statements: 95
        }
    },
    cache: false,
    detectOpenHandles: false,
    coveragePathIgnorePatterns: ['/node_modules/', '/lib/', '/index.ts'],
    testPathIgnorePatterns: ['/node_modules/', '/lib/'],
    passWithNoTests: true,
    moduleNameMapper,
    setupFiles: ['<rootDir>/jest.setup.ts']
};

module.exports = config;
