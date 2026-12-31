import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import execa from 'execa';
import { TypeScriptCompiler } from './typescript-compiler';

jest.mock('execa', () => ({
    __esModule: true,
    default: jest.fn()
}));

const mockedExeca = execa as jest.MockedFunction<typeof execa>;

describe('TypeScriptCompiler', () => {
    const cwd = path.resolve('/projects/my-project');

    beforeEach(() => {
        jest.clearAllMocks();
        mockedExeca.mockResolvedValue({ stdout: '' } as any);
    });

    describe('findTsconfig', () => {
        let project: string;

        beforeEach(() => {
            project = mkdtempSync(path.join(os.tmpdir(), 'axispark-cli-compiler-'));
        });

        afterEach(() => rmSync(project, { recursive: true, force: true }));

        it('prefers tsconfig.build.json to tsconfig.json', () => {
            const compiler = new TypeScriptCompiler(project);

            writeFileSync(path.join(project, 'tsconfig.json'), '{}');
            expect(compiler.findTsconfig()).toBe('tsconfig.json');

            writeFileSync(path.join(project, 'tsconfig.build.json'), '{}');
            expect(compiler.findTsconfig()).toBe('tsconfig.build.json');
        });

        it('fails when there is no tsconfig', () => {
            expect(() => new TypeScriptCompiler(project).findTsconfig()).toThrow('No tsconfig.build.json or tsconfig.json found');
        });
    });

    describe('compile', () => {
        it('runs the tsc of the project', async () => {
            await new TypeScriptCompiler(cwd).compile('tsconfig.json');

            expect(mockedExeca).toHaveBeenCalledWith('tsc', ['-p', 'tsconfig.json'], { cwd, stdio: 'pipe', preferLocal: true, localDir: cwd });
        });

        it.each([
            ['stdout', { stdout: 'src/app.ts(1,1): error TS2304', stderr: '', message: 'failed' }, 'src/app.ts(1,1): error TS2304'],
            ['stderr', { stdout: '', stderr: 'out of memory', message: 'failed' }, 'out of memory'],
            ['message', { stdout: '', stderr: '', message: 'killed' }, 'killed']
        ])('fails with the %s of the compiler', async (_, error, output) => {
            mockedExeca.mockRejectedValue(error);

            await expect(new TypeScriptCompiler(cwd).compile('tsconfig.json')).rejects.toThrow(`The TypeScript compiler failed:\n${output}`);
        });

        it('explains how to install the compiler when it is not found', async () => {
            mockedExeca.mockRejectedValue({ code: 'ENOENT' });

            await expect(new TypeScriptCompiler(cwd).compile('tsconfig.json')).rejects.toThrow('Install it with "npm install -D typescript"');
        });
    });

    describe('readOutDir', () => {
        it('resolves the outDir from the folder of the tsconfig', async () => {
            mockedExeca.mockResolvedValue({ stdout: '{ "compilerOptions": { "outDir": "./dist" } }' } as any);

            await expect(new TypeScriptCompiler(cwd).readOutDir('config/tsconfig.json')).resolves.toBe(path.join(cwd, 'config', 'dist'));
            expect(mockedExeca).toHaveBeenCalledWith('tsc', ['-p', 'config/tsconfig.json', '--showConfig'], expect.anything());
        });

        it.each(['{}', '{ "compilerOptions": {} }'])('returns undefined without an outDir: %s', async (stdout) => {
            mockedExeca.mockResolvedValue({ stdout } as any);

            await expect(new TypeScriptCompiler(cwd).readOutDir('tsconfig.json')).resolves.toBeUndefined();
        });
    });
});
