import { AxiSparkContext } from '@axisparkjs/core';
import { Injector } from '@axisparkjs/di';
import { HTTP_ADAPTER, HTTP_OPTIONS, RouteDefinition } from '@axisparkjs/http';
import { Logger } from '@axisparkjs/logger';
import { OpenApiDocumentGenerator } from '../document/openapi-document-generator';
import { OpenApiPlugin } from './openapi-plugin';
import { OpenApiPluginOptionsFactory } from './openapi-plugin-options-factory';

describe('OpenApiPlugin (documentation UI, enabled and secured)', () => {
    let logger: { child: jest.Mock; info: jest.Mock };
    let httpAdapter: { registerRoutes: jest.Mock; getRegisteredRoutes: jest.Mock };
    let documentGenerator: { generate: jest.Mock };
    let plugin: OpenApiPlugin;
    const context = { container: { bind: jest.fn() } } as unknown as AxiSparkContext;

    const response = () => {
        const result = { status: jest.fn(), header: jest.fn(), send: jest.fn(), json: jest.fn() };
        result.status.mockReturnValue(result);
        result.header.mockReturnValue(result);
        return result;
    };
    const routes = (): RouteDefinition[] => httpAdapter.registerRoutes.mock.calls[0]?.[0] ?? [];
    const register = (options: object) =>
        plugin.onRegister(context, OpenApiPluginOptionsFactory.create({ info: { title: 'Todo <API>', version: '1' }, ...options }));

    beforeEach(() => {
        logger = { child: jest.fn(), info: jest.fn().mockResolvedValue(undefined) };
        logger.child.mockReturnValue(logger);
        httpAdapter = { registerRoutes: jest.fn(), getRegisteredRoutes: jest.fn().mockReturnValue([]) };
        documentGenerator = { generate: jest.fn().mockReturnValue({ toObject: () => ({ openapi: '3.1.0' }), toYaml: () => 'openapi: 3.1.0' }) };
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

    it('should serve the documentation page and log its URL', async () => {
        await register({ ui: 'scalar' });
        await plugin.onStart();

        const uiRoute = routes().find((route) => route.propertyKey === 'getOpenApiUi') as RouteDefinition;
        const res = response();
        await uiRoute.handler({ response: res } as any);

        expect(uiRoute.path).toBe('/api/docs');
        expect(res.header).toHaveBeenCalledWith('Content-Type', 'text/html; charset=utf-8');
        expect(res.send).toHaveBeenCalledWith(expect.stringContaining('Scalar.createApiReference'));
        expect(res.send).toHaveBeenCalledWith(expect.stringContaining('"url":"/api/openapi.json"'));
        expect(logger.info).toHaveBeenCalledWith('UI (scalar): /api/docs');
    });

    it('should use the uiUrl option and the YAML document when the JSON one is not exposed', async () => {
        await register({ ui: 'swagger', uiUrl: '/reference', docsUrl: 'openapi', exposeJson: false });

        const uiRoute = routes().find((route) => route.propertyKey === 'getOpenApiUi') as RouteDefinition;
        const res = response();
        await uiRoute.handler({ response: res } as any);

        expect(uiRoute.path).toBe('/api/openapi/reference');
        expect(res.send).toHaveBeenCalledWith(expect.stringContaining('"url":"/api/openapi/openapi.yaml"'));
    });

    it('should serve no page without the ui option', async () => {
        await register({});
        await plugin.onStart();

        expect(routes().map((route) => route.propertyKey)).toEqual(['getOpenApiJson', 'getOpenApiYaml']);
        expect(logger.info).not.toHaveBeenCalledWith(expect.stringContaining('UI'));
    });

    it('should not generate the document nor serve routes when it is disabled', async () => {
        await register({ enabled: false, ui: 'redoc' });
        await plugin.onStart();

        expect(httpAdapter.registerRoutes).not.toHaveBeenCalled();
        expect(documentGenerator.generate).not.toHaveBeenCalled();
        expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('disabled'));
        expect(logger.info).not.toHaveBeenCalledWith(expect.stringContaining('Plugin started'));
    });

    it('should answer 401 to the requests that secured does not allow', async () => {
        const secured = jest.fn(async (requestContext: any) => requestContext.request.headers.authorization === 'secret');
        await register({ ui: 'redoc', secured });

        for (const route of routes()) {
            const denied = response();
            await route.handler({ request: { headers: {} }, response: denied } as any);
            expect(denied.status).toHaveBeenCalledWith(401);
            expect(denied.json).toHaveBeenCalledWith({ message: 'Unauthorized' });

            const allowed = response();
            await route.handler({ request: { headers: { authorization: 'secret' } }, response: allowed } as any);
            expect(allowed.status).not.toHaveBeenCalled();
        }
        expect(routes()).toHaveLength(3);
    });
});
