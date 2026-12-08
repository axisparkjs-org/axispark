import { execFile, spawn } from 'node:child_process';
import { access, cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(ROOT, 'packages/cli/lib/index.js');
const START_TIMEOUT = 20_000;

// Jest sets FORCE_COLOR in its workers, and it changes the format of the output of the compiler.
const { FORCE_COLOR: _forceColor, ...ENV } = process.env;

describe('build command - CLI', () => {
    let project: string;
    let manifestPath: string;

    const build = (...args: string[]) => execFileAsync(process.execPath, [CLI_PATH, 'build', ...args], { cwd: project, env: ENV });

    beforeEach(async () => {
        // The sample is copied with the packages of the repository, so it runs their compiled code as an installed application.
        project = await mkdtemp(path.join(os.tmpdir(), 'axispark-build-e2e-'));
        manifestPath = path.join(project, 'dist/axispark.manifest.json');
        await cp(path.join(ROOT, 'samples/hello-world/src'), path.join(project, 'src'), { recursive: true });
        await cp(path.join(ROOT, 'samples/hello-world/tsconfig.json'), path.join(project, 'tsconfig.json'));
        await symlink(path.join(ROOT, 'node_modules'), path.join(project, 'node_modules'), 'junction');

        const app = path.join(project, 'src/app.ts');
        await writeFile(app, (await readFile(app, 'utf8')).replace('LogLevel.Info', 'LogLevel.Debug'));
    });

    afterEach(async () => {
        await rm(project, { recursive: true, force: true });
    });

    it('builds a sample that starts from the manifest', async () => {
        await build();

        expect(JSON.parse(await readFile(manifestPath, 'utf8'))).toMatchObject({ version: 1, files: ['app.js', 'index.bootstrap.js', 'plugin.js'] });

        const output = await start(project);
        expect(output).toContain(`Loading 2 files from the manifest ${manifestPath}`);
        expect(output).toContain('HelloWorldPlugin started');
    }, 60_000);

    it('scans the file system when AXISPARK_SCANNER forces it or there is no manifest', async () => {
        await build();
        expect(await start(project, { AXISPARK_SCANNER: 'file-system' })).toContain(`Loading 2 files from ${path.join(project, 'dist')}`);

        await build('--no-manifest');
        await expect(access(manifestPath)).rejects.toThrow();
        expect(await start(project)).toContain(`Loading 2 files from ${path.join(project, 'dist')}`);
    }, 60_000);

    it('fails with the output of the compiler when the project does not compile', async () => {
        await writeFile(path.join(project, 'src/broken.ts'), "export const value: number = 'text';\n");

        await expect(build()).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('src/broken.ts(1,14): error TS2322') });
    }, 60_000);
});

/** Starts the built application and returns its output once it is running, or when it exits. It is killed when it does not start in time. */
function start(project: string, env: NodeJS.ProcessEnv = {}): Promise<string> {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ['dist/index.bootstrap.js'], { cwd: project, env: { ...ENV, ...env } });
        let output = '';
        const timeout = setTimeout(() => {
            child.kill('SIGKILL');
            reject(new Error(`The application did not start in ${START_TIMEOUT} ms. Output:\n${output}`));
        }, START_TIMEOUT);
        const onData = (chunk: Buffer) => {
            output += chunk.toString();
            if (output.includes('App running')) child.kill();
        };
        child.stdout.on('data', onData);
        child.stderr.on('data', onData);
        child.on('error', reject);
        child.on('close', () => {
            clearTimeout(timeout);
            resolve(output);
        });
    });
}
