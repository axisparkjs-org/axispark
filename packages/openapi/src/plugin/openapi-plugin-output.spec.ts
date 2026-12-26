import { AxiSparkContext } from '@axisparkjs/core';
import { Injector } from '@axisparkjs/di';
import { HTTP_ADAPTER, HTTP_OPTIONS } from '@axisparkjs/http';
import { Logger } from '@axisparkjs/logger';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OPENAPI_DOCUMENT } from '../di';
import { OpenApiDocumentDefinition } from '../document/openapi-document-definition';
import { OpenApiDocumentGenerator } from '../document/openapi-document-generator';
import { OpenApiPlugin } from './openapi-plugin';
import { OpenApiPluginOptionsFactory } from './openapi-plugin-options-factory';

describe('OpenApiPlugin (output files and transformDocument)', () => {
    let logger: { child: jest.Mock; info: jest.Mock };
    let context: { container: { bind: jest.Mock } };
    let plugin: OpenApiPlugin;
    let folder: string;

    const register = (options: object) =>
        plugin.onRegister(context as unknown as AxiSparkContext, OpenApiPluginOptionsFactory.create({ info: { title: 'Test', version: '1' }, ...options }));
    const boundDocument = (): OpenApiDocumentDefinition =>
        context.container.bind.mock.calls.find(([binding]) => binding.token === OPENAPI_DOCUMENT)?.[0].useValue;

    beforeEach(async () => {
        folder = await mkdtemp(join(tmpdir(), 'openapi-plugin-'));
        logger = { child: jest.fn(), info: jest.fn().mockResolvedValue(undefined) };
        logger.child.mockReturnValue(logger);
        context = { container: { bind: jest.fn() } };
        const httpAdapter = { registerRoutes: jest.fn(), getRegisteredRoutes: jest.fn().mockReturnValue([]) };
        const documentGenerator = { generate: jest.fn().mockReturnValue(new OpenApiDocumentDefinition({ openapi: '3.1.0', paths: {} })) };
        const injector = {
            get: jest.fn(async (token) => {
                if (token === HTTP_OPTIONS) return { basePath: '/api' };
                if (token === HTTP_ADAPTER) return httpAdapter;
                if (token === OpenApiDocumentGenerator) return documentGenerator;
                return undefined;
            })
        };
        plugin = new OpenApiPlugin(logger as unknown as Logger, injector as unknown as Injector);
    });

    afterEach(async () => {
        await rm(folder, { recursive: true, force: true });
    });

    it('should bind the generated document', async () => {
        await register({});

        expect(boundDocument().toObject()).toEqual({ openapi: '3.1.0', paths: {} });
    });

    it('should transform the document before serving and binding it', async () => {
        await register({ transformDocument: (document: Record<string, any>) => ({ ...document, 'x-team': 'core' }) });

        expect(boundDocument().toObject()).toEqual({ openapi: '3.1.0', paths: {}, 'x-team': 'core' });
    });

    it('should write the document to a file', async () => {
        const path = join(folder, 'openapi.yaml');

        await register({ outputFile: path });

        expect(await readFile(path, 'utf8')).toContain('openapi: 3.1.0');
        expect(logger.info).toHaveBeenCalledWith(`OpenAPI document written to ${path}`);
    });

    it('should write one file per format', async () => {
        const json = join(folder, 'out', 'api.json');
        const yaml = join(folder, 'out', 'api.txt');

        await register({ outputFile: { json, yaml } });

        expect(JSON.parse(await readFile(json, 'utf8'))).toEqual({ openapi: '3.1.0', paths: {} });
        expect(await readFile(yaml, 'utf8')).toContain('openapi: 3.1.0');
    });

    it('should skip the formats without a path', async () => {
        const json = join(folder, 'api.json');

        await register({ outputFile: { json } });

        expect(logger.info).toHaveBeenCalledTimes(2);
    });
});
