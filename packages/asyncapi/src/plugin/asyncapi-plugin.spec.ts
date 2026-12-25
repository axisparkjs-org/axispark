import { AxiSparkContext, PluginNotConfiguredError } from '@axisparkjs/core';
import { Injector } from '@axisparkjs/di';
import { HTTP_ADAPTER, HTTP_OPTIONS, HttpPlugin, RouteDefinition } from '@axisparkjs/http';
import { Logger } from '@axisparkjs/logger';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ASYNCAPI_DOCUMENT, ASYNCAPI_LOGGER, ASYNCAPI_OPTIONS } from '../di/tokens';
import { AsyncApiDocumentDefinition } from '../document/asyncapi-document-definition';
import { AsyncApiDocumentGenerator } from '../document/asyncapi-document-generator';
import { AsyncApiPlugin } from './asyncapi-plugin';
import { AsyncApiPluginOptionsFactory } from './asyncapi-plugin-options-factory';

describe('AsyncApiPlugin', () => {
    const documentObject = { asyncapi: '3.0.0', info: { title: 'Chat', version: '1' } };
    let logger: { child: jest.Mock; info: jest.Mock; warn: jest.Mock };
    let httpAdapter: { registerRoutes: jest.Mock };
    let httpOptions: { basePath?: string };
    let context: { container: { bind: jest.Mock }; plugins: { getAll: jest.Mock } };
    let plugin: AsyncApiPlugin;
    let folder: string;

    const register = (options: object = {}) =>
        plugin.onRegister(context as unknown as AxiSparkContext, AsyncApiPluginOptionsFactory.create({ info: { title: 'Chat', version: '1' }, ...options }));
    const routes = (): RouteDefinition[] => httpAdapter.registerRoutes.mock.calls[0]?.[0] ?? [];
    const bound = (token: unknown) => context.container.bind.mock.calls.find(([binding]) => binding.token === token)?.[0].useValue;
    const respond = async (route: RouteDefinition) => {
        const response = { json: jest.fn(), send: jest.fn(), header: jest.fn() };
        response.header.mockReturnValue(response);
        await route.handler({ response } as any);
        return response;
    };

    beforeEach(async () => {
        folder = await mkdtemp(join(tmpdir(), 'asyncapi-plugin-'));
        logger = { child: jest.fn(), info: jest.fn(), warn: jest.fn() };
        logger.child.mockReturnValue(logger);
        httpAdapter = { registerRoutes: jest.fn() };
        httpOptions = { basePath: '/api' };
        context = { container: { bind: jest.fn() }, plugins: { getAll: jest.fn().mockReturnValue([{ type: HttpPlugin }]) } };
        const generator = { generate: jest.fn().mockReturnValue(new AsyncApiDocumentDefinition(documentObject)) };
        const injector = {
            get: jest.fn(async (token) => {
                if (token === HTTP_OPTIONS) return httpOptions;
                if (token === HTTP_ADAPTER) return httpAdapter;
                if (token === AsyncApiDocumentGenerator) return generator;
                return undefined;
            })
        };
        plugin = new AsyncApiPlugin(logger as unknown as Logger, injector as unknown as Injector);
    });

    afterEach(async () => {
        await rm(folder, { recursive: true, force: true });
    });

    it('should fail without options', async () => {
        await expect(plugin.onRegister(context as unknown as AxiSparkContext)).rejects.toThrow(PluginNotConfiguredError);
    });

    it('should bind the options, the logger and the document', async () => {
        await register();

        expect(bound(ASYNCAPI_OPTIONS)).toMatchObject({ info: { title: 'Chat', version: '1' } });
        expect(bound(ASYNCAPI_LOGGER)).toBe(logger);
        expect(bound(ASYNCAPI_DOCUMENT).toObject()).toEqual(documentObject);
        expect(logger.child).toHaveBeenCalledWith('AsyncApiPlugin');
    });

    it('should serve the JSON and YAML documents under the base path of the HTTP plugin', async () => {
        await register();

        expect(routes().map((route) => route.path)).toEqual(['/api/asyncapi.json', '/api/asyncapi.yaml']);
        expect((await respond(routes()[0])).json).toHaveBeenCalledWith(documentObject);
        const yaml = await respond(routes()[1]);
        expect(yaml.header).toHaveBeenCalledWith('Content-Type', 'text/yaml');
        expect(yaml.send).toHaveBeenCalledWith(expect.stringContaining('asyncapi: 3.0.0'));

        await plugin.onStart();
        expect(logger.info).toHaveBeenCalledWith('JSON: /api/asyncapi.json');
        expect(logger.info).toHaveBeenCalledWith('YAML: /api/asyncapi.yaml');
    });

    it('should use the custom paths, without the global prefix', async () => {
        httpOptions = {};
        await register({ globalPrefix: false, docsUrl: 'docs/', jsonDocumentUrl: '/events.json', exposeYaml: false });

        expect(routes().map((route) => route.path)).toEqual(['/docs/events.json']);
    });

    it('should use the default paths when the options do not have them', async () => {
        httpOptions = {};
        await plugin.onRegister(context as unknown as AxiSparkContext, {
            plugin: AsyncApiPlugin,
            info: { title: 'Chat', version: '1' },
            exposeJson: true,
            exposeYaml: true
        });

        expect(routes().map((route) => route.path)).toEqual(['/asyncapi.json', '/asyncapi.yaml']);
    });

    it('should not serve the documents when they are not exposed', async () => {
        await register({ exposeJson: false, exposeYaml: false });

        expect(httpAdapter.registerRoutes).not.toHaveBeenCalled();
        await plugin.onStart();
        expect(logger.info).not.toHaveBeenCalledWith(expect.stringContaining('JSON:'));
    });

    it('should warn when the HTTP plugin is not registered', async () => {
        context.plugins.getAll.mockReturnValue([]);

        await register();

        expect(httpAdapter.registerRoutes).not.toHaveBeenCalled();
        expect(logger.warn).toHaveBeenCalledWith('The HttpPlugin is not registered: the AsyncAPI document is not served');
    });

    it('should write the document to one file, or to one file per format', async () => {
        const single = join(folder, 'asyncapi.yaml');
        await register({ outputFile: single });
        expect(await readFile(single, 'utf8')).toContain('asyncapi: 3.0.0');
        expect(logger.info).toHaveBeenCalledWith(`AsyncAPI document written to ${single}`);

        const json = join(folder, 'out', 'asyncapi.json');
        await register({ outputFile: { json } });
        expect(JSON.parse(await readFile(json, 'utf8'))).toEqual(documentObject);
    });

    it('should log when it stops', async () => {
        await plugin.onStop();

        expect(logger.info).toHaveBeenCalledWith('Plugin stopped');
    });
});
