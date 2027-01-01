import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MigrationCommandRunner } from './migration-command-runner';

describe('MigrationCommandRunner', () => {
    const env = MigrationCommandRunner.ON_START_ENV;
    let project: string;

    /* A project with a fake @axisparkjs/data and a fake application, so the modules are loaded from the project as in a real one. */
    const createProject = async (get: string, withData = true) => {
        await writeFile(path.join(project, 'package.json'), '{ "name": "project" }');
        if (withData) {
            const data = path.join(project, 'node_modules/@axisparkjs/data');
            await mkdir(data, { recursive: true });
            await writeFile(path.join(data, 'package.json'), '{ "name": "@axisparkjs/data", "main": "index.js" }');
            await writeFile(path.join(data, 'index.js'), 'exports.MigrationRunner = class MigrationRunner {};');
        }
        await writeFile(
            path.join(project, 'app.js'),
            `
            const fs = require('node:fs');
            const { MigrationRunner } = require('@axisparkjs/data');
            const events = [];
            exports.app = {
                async init() { events.push('init:' + process.env.${env}); },
                async get(token) { if (token !== MigrationRunner) throw new Error('Unknown token'); ${get} },
                async destroy() { events.push('destroy'); fs.writeFileSync(__dirname + '/events.json', JSON.stringify(events)); }
            };
            `
        );
    };
    const events = async () => JSON.parse(await readFile(path.join(project, 'events.json'), 'utf8'));

    beforeEach(async () => {
        project = await mkdtemp(path.join(os.tmpdir(), 'axispark-migration-runner-'));
        delete process.env[env];
    });

    afterEach(async () => {
        delete process.env[env];
        await rm(project, { recursive: true, force: true });
    });

    it('initializes the application without migrating, runs the action and destroys the application', async () => {
        await createProject(`return { status: async (dataSource) => [{ dataSource, name: 'a1798761600000', timestamp: 1798761600000, executed: false }] };`);
        process.env[env] = 'run';

        const result = await new MigrationCommandRunner(project).execute({ entry: 'app.js' }, (runner) => runner.status('PRIMARY'));

        expect(result).toEqual([{ dataSource: 'PRIMARY', name: 'a1798761600000', timestamp: 1798761600000, executed: false }]);
        expect(await events()).toEqual(['init:none', 'destroy']);
        expect(process.env[env]).toBe('run');
    });

    it('fails and destroys the application when it has no MigrationRunner', async () => {
        await createProject(`throw new Error('Not bound');`);

        await expect(new MigrationCommandRunner(project).execute({ entry: 'app.js', exportName: 'app' }, jest.fn())).rejects.toThrow(
            'The application does not have migrations: use the DataPlugin of @axisparkjs/data.'
        );
        expect(await events()).toEqual(['init:none', 'destroy']);
        expect(process.env[env]).toBeUndefined();
    });

    it('fails when the project does not have @axisparkjs/data', async () => {
        await createProject('return {};', false);

        await expect(new MigrationCommandRunner(project).execute({ entry: 'app.js' }, jest.fn())).rejects.toThrow(
            /Cannot load "@axisparkjs\/data" from the project: .* Install @axisparkjs\/data in the project\./
        );
    });
});
