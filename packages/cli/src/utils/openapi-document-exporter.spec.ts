import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { OpenApiDocumentExporter } from './openapi-document-exporter';

describe('OpenApiDocumentExporter', () => {
    let project: string;

    /* A project with a fake @axisparkjs/openapi and a fake application, so the modules are loaded from the project as in a real one. */
    const createProject = async (app: string, withOpenApi = true) => {
        await writeFile(path.join(project, 'package.json'), '{ "name": "project" }');
        if (withOpenApi) {
            const openapi = path.join(project, 'node_modules/@axisparkjs/openapi');
            await mkdir(openapi, { recursive: true });
            await writeFile(path.join(openapi, 'package.json'), '{ "name": "@axisparkjs/openapi", "main": "index.js" }');
            await writeFile(path.join(openapi, 'index.js'), "exports.OPENAPI_DOCUMENT = Symbol('OPENAPI_DOCUMENT');");
        }
        await writeFile(path.join(project, 'app.js'), app);
    };
    const application = (document: string, exportLine = 'exports.app = app;') => `
        const fs = require('node:fs');
        const { OPENAPI_DOCUMENT } = require('@axisparkjs/openapi');
        const events = [];
        const app = {
            events,
            async init() { events.push('init'); },
            async get(token) { if (token !== OPENAPI_DOCUMENT) throw new Error('Unknown token'); ${document} },
            async destroy() { events.push('destroy'); fs.writeFileSync(__dirname + '/events.json', JSON.stringify(events)); }
        };
        ${exportLine}
    `;
    const document = `return { writeToFile: async (file, format) => { events.push('write'); fs.writeFileSync(file, JSON.stringify({ format: format ?? null })); } };`;

    beforeEach(async () => {
        project = await mkdtemp(path.join(os.tmpdir(), 'axispark-openapi-exporter-'));
    });

    afterEach(async () => {
        await rm(project, { recursive: true, force: true });
    });

    it('initializes the application, writes the document and destroys the application', async () => {
        await createProject(application(document));

        const output = await new OpenApiDocumentExporter(project).export({ entry: 'app.js', output: 'openapi.yaml', format: 'yaml' });

        expect(output).toBe(path.join(project, 'openapi.yaml'));
        expect(JSON.parse(await readFile(output, 'utf8'))).toEqual({ format: 'yaml' });
        expect(JSON.parse(await readFile(path.join(project, 'events.json'), 'utf8'))).toEqual(['init', 'write', 'destroy']);
    });

    it('uses the default export and the given export name', async () => {
        await createProject(application(document, 'module.exports = { default: app };'));

        await expect(new OpenApiDocumentExporter(project).export({ entry: 'app.js', output: 'a.json', exportName: 'server' })).resolves.toBe(
            path.join(project, 'a.json')
        );
    });

    it('fails and destroys the application when it has no OpenAPI document', async () => {
        await createProject(application(`throw new Error('Not bound');`));

        await expect(new OpenApiDocumentExporter(project).export({ entry: 'app.js', output: 'a.json' })).rejects.toThrow(
            'The application does not generate an OpenAPI document'
        );
        expect(JSON.parse(await readFile(path.join(project, 'events.json'), 'utf8'))).toEqual(['init', 'destroy']);
    });

    it('fails when the entry does not exist or does not export an application', async () => {
        await createProject('exports.app = {};');
        const exporter = new OpenApiDocumentExporter(project);

        await expect(exporter.export({ entry: 'missing.js', output: 'a.json' })).rejects.toThrow('The entry "missing.js" does not exist.');
        await expect(exporter.export({ entry: 'app.js', output: 'a.json' })).rejects.toThrow('"app.js" does not export an AxiSpark.js application as "app"');
    });

    it('fails when the project does not have @axisparkjs/openapi', async () => {
        await createProject(application(document), false);

        await expect(new OpenApiDocumentExporter(project).export({ entry: 'app.js', output: 'a.json' })).rejects.toThrow(
            /Cannot load "@axisparkjs\/openapi" from the project: .* Install @axisparkjs\/openapi in the project\./
        );
    });

    it('fails when a TypeScript entry is used without ts-node in the project', async () => {
        await createProject('exports.app = {};');
        await writeFile(path.join(project, 'app.ts'), 'export const app = {};');

        await expect(new OpenApiDocumentExporter(project).export({ entry: 'app.ts', output: 'a.json' })).rejects.toThrow(/Cannot load "ts-node"/);
    });
});
