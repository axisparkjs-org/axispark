import SwaggerParser from '@apidevtools/swagger-parser';
import { AxiSparkCore } from '@axisparkjs/core';
import { HttpPlugin } from '@axisparkjs/http';
import { OpenApiPlugin } from '@axisparkjs/openapi';
import { app as appExpress } from '@axisparkjs/samples/openapi-documents-this-project/src/app-express';
import { app as appFasitfy } from '@axisparkjs/samples/openapi-documents-this-project/src/app-fastify';
import { ExpressHttpAdapter } from '@axisparkjs/http-express';
import { FastifyHttpAdapter } from '@axisparkjs/http-fastify';
import { E2eTestFactory } from './support/e2e-test-factory';

describe.each([
    { name: 'Express', app: appExpress },
    { name: 'Fastify', app: appFasitfy }
])('OpenApi Documents This Project ($name)', ({ app, name }) => {
    let axiSparkCore: AxiSparkCore;

    beforeAll(async () => {
        axiSparkCore = E2eTestFactory.create({
            app
        });
        await axiSparkCore.init();
        await axiSparkCore.run();
    });

    it('should create an instance of AxiSparkTestCore', () => {
        expect(axiSparkCore).toBeInstanceOf(AxiSparkCore);
    });

    it('should create the app with OpenApi Plugin', async () => {
        const plugins = axiSparkCore.used();
        expect(plugins).toHaveLength(2);
        expect(plugins).toStrictEqual([
            {
                type: OpenApiPlugin,
                options: expect.objectContaining({
                    info: {
                        title: 'OpenApi Documents This Project',
                        version: '1.0.0',
                        description: 'This project demonstrates how to use the OpenApiPlugin to generate OpenAPI documents for your API.',
                        servers: [
                            {
                                url: 'http://pepe:3000/api',
                                description: 'Local server'
                            }
                        ],
                        contact: {
                            name: 'Pablo',
                            email: 'pablogalvez31@gmail.com'
                        },
                        license: {
                            name: 'MIT',
                            url: 'https://opensource.org/licenses/MIT'
                        },
                        tags: [
                            {
                                name: 'todos',
                                description: 'Operations related to todos'
                            }
                        ],
                        summary: 'This project demonstrates how to use the OpenApiPlugin to generate OpenAPI documents for your API.',
                        termsOfService: 'https://example.com/terms',
                        externalDocs: {
                            description: 'Find more info here',
                            url: 'https://example.com'
                        }
                    }
                })
            },
            {
                type: HttpPlugin,
                options: expect.objectContaining({
                    basePath: '/api',
                    adapter: name === 'Express' ? ExpressHttpAdapter : FastifyHttpAdapter,
                    plugin: HttpPlugin,
                    port: E2eTestFactory.port
                })
            }
        ]);
    });

    it('should handle GET requests to /api/openapi.json', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.json`, {
            method: 'GET'
        });
        expect(response.status).toBe(200);
        const json = await response.json();
        expect(json).toEqual(
            expect.objectContaining({
                openapi: '3.1.0',
                info: expect.objectContaining({
                    title: 'OpenApi Documents This Project',
                    version: '1.0.0'
                })
            })
        );
    });

    it('should serve the documentation page', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/docs`);

        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('text/html');
        const html = await response.text();
        expect(html).toContain('<title>OpenApi Documents This Project</title>');
        expect(html).toContain('"url":"/api/openapi.json"');
    });

    it('should document the enums as reusable schemas', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.json`);
        const json = await response.json();

        expect(json.components.schemas.Todo.properties.priority).toEqual({
            $ref: '#/components/schemas/TodoPriority',
            description: 'The priority of the task'
        });
        expect(json.components.schemas.TodoPriority).toEqual({ type: 'string', enum: ['low', 'high'] });
        expect(json.paths['/api/todos'].post.requestBody.required).toBe(true);
    });

    it('should document the operations with the operation decorators', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.json`);
        const json = await response.json();

        expect(json.paths['/api/todos'].get).toEqual(
            expect.objectContaining({ summary: 'List the todos', description: 'Returns every todo, in creation order.', tags: ['todos'] })
        );
        expect(json.paths['/api/todos/{index}'].get.parameters).toContainEqual(
            expect.objectContaining({
                name: 'index',
                in: 'path',
                required: true,
                description: 'The position of the todo',
                schema: { type: 'integer', minimum: 0 }
            })
        );
        expect(json.paths['/api/todos/internal']).toBeUndefined();
    });

    it('should document the responses and request bodies implied by the framework metadata', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.json`);
        const json = await response.json();

        expect(json.paths['/api/files'].post.responses).toEqual({
            202: { description: 'Accepted' },
            408: { description: 'Request Timeout' }
        });
        expect(json.paths['/api/files'].post.requestBody).toEqual({
            required: true,
            content: {
                'multipart/form-data': {
                    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } }
                }
            }
        });
    });

    it('should document the security schemes and the requirements of the secured routes', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.json`);
        const json = await response.json();

        expect(json.security).toBeUndefined();
        expect(json.components.securitySchemes).toEqual({
            bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' }
        });
        expect(json.paths['/api/reports'].get.security).toEqual([{ bearer: [] }]);
        expect(json.paths['/api/reports'].get.responses).toEqual(
            expect.objectContaining({ 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' } })
        );
        expect(json.paths['/api/reports/export'].get.security).toEqual([{ apiKey: [] }]);
        expect(json.paths['/api/todos'].get.security).toBeUndefined();
    });

    it('should serve a valid OpenAPI 3.1 document', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.json`);
        const json = await response.json();

        await expect(SwaggerParser.validate(json)).resolves.toBeDefined();
        expect(json.security).toBeUndefined();
        expect(json.components.schemas.Todo.properties.Task).toEqual(expect.not.objectContaining({ required: expect.anything() }));
    });

    it('should handle GET requests to /api/openapi.json and have all the routes defined', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.json`, {
            method: 'GET'
        });
        expect(response.status).toBe(200);
        const json = await response.json();
        expect(json).toEqual(
            expect.objectContaining({
                paths: expect.objectContaining({
                    '/api/todos': { get: expect.any(Object), post: expect.any(Object) },
                    '/api/todos/{index}': { get: expect.any(Object), put: expect.any(Object), delete: expect.any(Object) }
                })
            })
        );
    });

    it('should handle GET requests to /api/openapi.json and have defined all schemas', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.json`, {
            method: 'GET'
        });
        expect(response.status).toBe(200);
        const json = await response.json();
        expect(json).toEqual(
            expect.objectContaining({
                components: expect.objectContaining({
                    schemas: expect.objectContaining({
                        Todo: expect.any(Object),
                        TodoExtra: expect.any(Object)
                    })
                })
            })
        );
    });

    it('should handle GET requests to /api/openapi.yaml', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.yaml`, {
            method: 'GET'
        });
        expect(response.status).toBe(200);
        const text = await response.text();
        expect(text).toContain('openapi: 3.1.0');
        expect(text).toContain('title: OpenApi Documents This Project');
        expect(text).toContain('version: 1.0.0');
    });

    it('should handle GET requests to /api/openapi.yaml and have all the routes defined', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.yaml`, {
            method: 'GET'
        });
        expect(response.status).toBe(200);
        const text = await response.text();
        expect(text).toContain('/api/todos:');
        expect(text).toContain('/api/todos/{index}:');
    });

    it('should handle GET requests to /api/openapi.yaml and have defined all schemas', async () => {
        const response = await fetch(`${E2eTestFactory.url}/api/openapi.yaml`, {
            method: 'GET'
        });
        expect(response.status).toBe(200);
        const text = await response.text();
        expect(text).toContain('Todo:');
        expect(text).toContain('TodoExtra:');
    });

    afterAll(async () => {
        await axiSparkCore.destroy();
    });
});
