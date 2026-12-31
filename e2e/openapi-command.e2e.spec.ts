import { execFile } from 'node:child_process';
import { access, cp, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(ROOT, 'packages/cli/lib/index.js');

// Jest sets FORCE_COLOR in its workers, and it changes the format of the output.
const { FORCE_COLOR: _forceColor, ...ENV } = process.env;

describe('openapi command - CLI', () => {
    let project: string;

    const openapi = (...args: string[]) => execFileAsync(process.execPath, [CLI_PATH, 'openapi', ...args], { cwd: project, env: ENV });

    beforeEach(async () => {
        // The sample is copied with the packages of the repository, so it runs their compiled code as an installed application.
        project = await mkdtemp(path.join(os.tmpdir(), 'axispark-openapi-e2e-'));
        await cp(path.join(ROOT, 'samples/openapi-documents-this-project/src'), path.join(project, 'src'), { recursive: true });
        await cp(path.join(ROOT, 'samples/openapi-documents-this-project/tsconfig.json'), path.join(project, 'tsconfig.json'));
        await symlink(path.join(ROOT, 'node_modules'), path.join(project, 'node_modules'), 'junction');
    });

    afterEach(async () => {
        await rm(project, { recursive: true, force: true });
    });

    it('writes the document of a TypeScript entry without starting the server', async () => {
        const { stdout } = await openapi('--entry', 'src/app-express.ts', '--output', 'docs/openapi.json');

        const document = JSON.parse(await readFile(path.join(project, 'docs/openapi.json'), 'utf8'));
        expect(document).toMatchObject({ openapi: '3.1.0', info: { title: 'OpenApi Documents This Project' } });
        expect(document.paths).toHaveProperty('/api/todos');
        expect(stdout).not.toContain('Listening on');
    }, 60_000);

    it('writes YAML for a .yaml output', async () => {
        await openapi('-e', 'src/app-fastify.ts', '-o', 'openapi.yaml');

        expect(await readFile(path.join(project, 'openapi.yaml'), 'utf8')).toContain('openapi: 3.1.0');
    }, 60_000);

    it('fails when the entry does not export an application', async () => {
        await expect(openapi('--entry', 'src/todo.ts')).rejects.toMatchObject({
            code: 1,
            stderr: expect.stringContaining('does not export an AxiSpark.js application')
        });
        await expect(access(path.join(project, 'openapi.json'))).rejects.toThrow();
    }, 60_000);
});
