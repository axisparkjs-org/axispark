import { existsSync } from 'node:fs';
import path from 'node:path';
import ora from 'ora';

jest.mock('node:fs', () => ({ ...jest.requireActual('node:fs'), existsSync: jest.fn() }));

jest.mock('ora', () => ({
    __esModule: true,
    default: jest.fn()
}));

const compiler = { findTsconfig: jest.fn(), compile: jest.fn(), readOutDir: jest.fn() };
const writer = { write: jest.fn(), remove: jest.fn() };
const TypeScriptCompilerMock = jest.fn();
const ManifestWriterMock = jest.fn();

jest.mock('../utils/typescript-compiler', () => ({ TypeScriptCompiler: TypeScriptCompilerMock }));
jest.mock('../utils/manifest-writer', () => ({ ManifestWriter: ManifestWriterMock }));

const mockedExistsSync = jest.mocked(existsSync);

describe('build command', () => {
    const cwd = process.cwd();
    const dist = path.join(cwd, 'dist');
    let spinner: { start: jest.Mock; succeed: jest.Mock; fail: jest.Mock };

    /** Commander keeps the options of the previous execution, so each test loads the command again. */
    const run = async (...args: string[]) => {
        let command!: typeof import('./build').buildCommand;
        await jest.isolateModulesAsync(async () => {
            command = (await import('./build')).buildCommand;
        });
        await command.parseAsync(args, { from: 'user' });
    };

    beforeEach(() => {
        jest.resetAllMocks();
        spinner = { start: jest.fn().mockReturnThis(), succeed: jest.fn(), fail: jest.fn() };
        jest.mocked(ora).mockReturnValue(spinner as any);
        mockedExistsSync.mockReturnValue(true);
        TypeScriptCompilerMock.mockImplementation(() => compiler);
        ManifestWriterMock.mockImplementation(() => writer);
        compiler.findTsconfig.mockReturnValue('tsconfig.build.json');
        compiler.readOutDir.mockResolvedValue(dist);
        writer.write.mockResolvedValue(3);
    });

    it('compiles with the tsconfig of the project and writes the manifest in its outDir', async () => {
        await run();

        expect(TypeScriptCompilerMock).toHaveBeenCalledWith(cwd);
        expect(compiler.compile).toHaveBeenCalledWith('tsconfig.build.json');
        expect(compiler.readOutDir).toHaveBeenCalledWith('tsconfig.build.json');
        expect(ManifestWriterMock).toHaveBeenCalledWith(dist);
        expect(writer.write).toHaveBeenCalled();
        expect(spinner.succeed).toHaveBeenCalledWith(expect.stringContaining('Build done — 3 modules in the manifest'));
    });

    it('uses the --project and --out-dir options', async () => {
        await run('-p', 'tsconfig.prod.json', '--out-dir', 'build/src');

        expect(compiler.compile).toHaveBeenCalledWith('tsconfig.prod.json');
        expect(compiler.readOutDir).not.toHaveBeenCalled();
        expect(ManifestWriterMock).toHaveBeenCalledWith(path.join(cwd, 'build/src'));
        expect(writer.write).toHaveBeenCalled();
    });

    it('removes the previous manifest with --no-manifest', async () => {
        await run('--no-manifest');

        expect(compiler.compile).toHaveBeenCalled();
        expect(writer.write).not.toHaveBeenCalled();
        expect(ManifestWriterMock).toHaveBeenCalledWith(dist);
        expect(writer.remove).toHaveBeenCalled();
        expect(spinner.succeed).toHaveBeenCalledWith(expect.stringContaining('Build done'));
    });

    it('does not need an outDir with --no-manifest', async () => {
        compiler.readOutDir.mockResolvedValue(undefined);

        await run('--no-manifest');

        expect(writer.remove).not.toHaveBeenCalled();
        expect(spinner.succeed).toHaveBeenCalled();
    });

    it('fails when there is no tsconfig', async () => {
        compiler.findTsconfig.mockImplementation(() => {
            throw new Error('No tsconfig.build.json or tsconfig.json found');
        });

        await expect(run()).rejects.toThrow('No tsconfig.build.json or tsconfig.json found');
        expect(compiler.compile).not.toHaveBeenCalled();
    });

    it('fails when the compilation fails', async () => {
        compiler.compile.mockRejectedValue(new Error('The TypeScript compiler failed'));

        await expect(run()).rejects.toThrow('The TypeScript compiler failed');
        expect(spinner.fail).toHaveBeenCalledWith(expect.stringContaining('Build failed'));
        expect(writer.write).not.toHaveBeenCalled();
    });

    it('fails when the tsconfig does not have an outDir', async () => {
        compiler.readOutDir.mockResolvedValue(undefined);

        await expect(run()).rejects.toThrow('"tsconfig.build.json" does not have an "outDir". Add it, or use the --out-dir option.');
    });

    it('fails when the output folder does not exist', async () => {
        mockedExistsSync.mockImplementation((file) => file !== dist);

        await expect(run()).rejects.toThrow(`The output folder "${dist}" does not exist.`);
    });
});
