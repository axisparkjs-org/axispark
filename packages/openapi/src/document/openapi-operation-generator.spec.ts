import SwaggerParser from '@apidevtools/swagger-parser';
import { ParameterGenerator } from '@axisparkjs/engine';
import { Body, HttpMethod, Path, Query, RouteDefinition } from '@axisparkjs/http';
import { OpenApiBody } from '../decorators/openapi-body';
import { OpenApiExclude } from '../decorators/openapi-exclude';
import { OpenApiOperation } from '../decorators/openapi-operation';
import { OpenApiCookie, OpenApiHeader, OpenApiParam, OpenApiQuery } from '../decorators/openapi-parameter';
import { OpenApiProperty } from '../decorators/openapi-property';
import { OpenApiResponse } from '../decorators/openapi-response';
import { OpenApiSchema } from '../decorators/openapi-schema';
import { OpenApiTags } from '../decorators/openapi-tags';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { OpenApiDocumentGenerator } from './openapi-document-generator';
import { OpenApiOperationGenerator } from './openapi-operation-generator';

@OpenApiSchema()
class Todo {
    @OpenApiProperty({ type: 'string' })
    task: string;
}

@OpenApiTags('Todos')
class TodoController {
    @OpenApiOperation({ summary: 'Find a todo', description: 'Returns a todo by id', deprecated: true, externalDocs: { url: 'https://example.com' } })
    @OpenApiTags('Read', 'Todos')
    @OpenApiParam({ name: 'id', description: 'Todo id', format: 'uuid' })
    @OpenApiQuery({ name: 'fields', type: 'array', items: [{ type: 'string' }], examples: { all: { value: ['task'] } } })
    @OpenApiHeader({ name: 'X-Trace', required: true, type: 'string', deprecated: true })
    @OpenApiCookie({ name: 'session', type: 'string', example: 'abc' })
    @OpenApiResponse({ statusCode: 200, description: 'The todo', type: Todo, examples: { simple: { summary: 'A todo', value: { task: 'Write' } } } })
    @OpenApiResponse({ statusCode: 404, description: 'Not found', examples: { missing: { value: { message: 'Not found' } } } })
    find(@Path('id') _id: string, @Query('fields') _fields: string) {}

    @OpenApiOperation({ operationId: 'createTodo' })
    @OpenApiBody({
        description: 'The todo',
        required: true,
        contentType: ['application/json', 'application/xml'],
        examples: { simple: { value: { task: 'a' } } }
    })
    create(@Body() _todo: Todo) {}

    @OpenApiBody({ type: 'string', maxLength: 10 })
    rename(@Body() _name: string) {}

    @OpenApiExclude()
    internal() {}
}

@OpenApiExclude()
class InternalController {
    list() {}
}

class StatusController {
    @OpenApiQuery({ name: 'verbose', type: 'boolean' })
    get() {}
}

const route = (target: any, propertyKey: string, httpMethod = HttpMethod.Get, path = `/${propertyKey}`) =>
    new RouteDefinition(target, propertyKey, httpMethod, path, ['*'], ['*'], async () => {});

describe('OpenApiOperationGenerator', () => {
    const options = (extra: Partial<OpenApiPluginOptions> = {}) => ({ info: { title: 'Test', version: '1' }, ...extra }) as OpenApiPluginOptions;
    const resolver = { resolve: () => undefined };
    const schemaFactory = (metadata: any) => ({ generated: metadata.type });

    beforeAll(() => {
        for (const parameter of ['path', 'query', 'body']) ParameterGenerator.registerParameter(parameter, resolver);
    });

    describe('isExcluded', () => {
        it('should exclude the routes with @OpenApiExclude on the method or the class', () => {
            const generator = new OpenApiOperationGenerator(options());

            expect(generator.isExcluded(route(TodoController, 'internal'))).toBe(true);
            expect(generator.isExcluded(route(InternalController, 'list'))).toBe(true);
            expect(generator.isExcluded(route(TodoController, 'find'))).toBe(false);
        });
    });

    describe('describe', () => {
        it('should use @OpenApiOperation and merge the tags of the class and the method', () => {
            expect(new OpenApiOperationGenerator(options()).describe(route(TodoController, 'find'), 'todo-find', 'GET /find')).toEqual({
                operationId: 'todo-find',
                summary: 'Find a todo',
                description: 'Returns a todo by id',
                deprecated: true,
                externalDocs: { url: 'https://example.com' },
                tags: ['Todos', 'Read']
            });
        });

        it('should use the operationId of @OpenApiOperation', () => {
            expect(new OpenApiOperationGenerator(options()).describe(route(TodoController, 'create'), 'todo-create', 'POST').operationId).toBe('createTodo');
        });

        it('should use the generated summary and the name of the controller as tag by default', () => {
            expect(new OpenApiOperationGenerator(options()).describe(route(StatusController, 'get'), 'status-get', 'GET /get')).toEqual(
                expect.objectContaining({ summary: 'GET /get', tags: ['Status'] })
            );
        });

        it('should omit the default summary and tags when the options are disabled', () => {
            const generator = new OpenApiOperationGenerator(options({ defaultSummary: false, defaultTags: false }));

            expect(generator.describe(route(StatusController, 'get'), 'status-get', 'GET /get')).toEqual(
                expect.objectContaining({ summary: undefined, tags: undefined })
            );
        });

        it('should not tag a controller whose name is only Controller', () => {
            class Controller {}

            expect(new OpenApiOperationGenerator(options()).describe(route(Controller, 'get'), 'get', 'GET').tags).toBeUndefined();
        });
    });

    describe('generateParameters', () => {
        it('should complete the inferred parameters and add the declared ones', () => {
            const inferred = [
                { name: 'id', in: 'path', schema: { type: 'string' }, required: true },
                { name: 'fields', in: 'query', schema: { type: 'string' } }
            ];

            expect(new OpenApiOperationGenerator(options()).generateParameters(route(TodoController, 'find'), inferred, schemaFactory)).toEqual([
                expect.objectContaining({ name: 'id', in: 'path', required: true, description: 'Todo id', schema: { type: 'string', format: 'uuid' } }),
                expect.objectContaining({ name: 'fields', in: 'query', schema: { generated: 'array' }, examples: { all: { value: ['task'] } } }),
                expect.objectContaining({ name: 'X-Trace', in: 'header', required: true, deprecated: true, schema: { generated: 'string' } }),
                expect.objectContaining({ name: 'session', in: 'cookie', example: 'abc', schema: { generated: 'string' } })
            ]);
        });

        it('should add the declared parameters to a route without parameters', () => {
            expect(new OpenApiOperationGenerator(options()).generateParameters(route(StatusController, 'get'), undefined, schemaFactory)).toEqual([
                expect.objectContaining({ name: 'verbose', in: 'query', schema: { generated: 'boolean' } })
            ]);
        });

        it('should return the inferred parameters without declared ones', () => {
            const inferred = [{ name: 'a', in: 'query' }];

            expect(new OpenApiOperationGenerator(options()).generateParameters(route(TodoController, 'create'), inferred, schemaFactory)).toBe(inferred);
        });
    });

    describe('generateRequestBody', () => {
        it('should describe the inferred body with its media types and examples', () => {
            const inferred = { content: { 'application/json': { schema: { $ref: '#/components/schemas/Todo' } } } };
            const content = { schema: { $ref: '#/components/schemas/Todo' }, examples: { simple: { value: { task: 'a' } } } };

            expect(new OpenApiOperationGenerator(options()).generateRequestBody(route(TodoController, 'create'), inferred, schemaFactory)).toEqual({
                description: 'The todo',
                required: true,
                content: { 'application/json': content, 'application/xml': content }
            });
        });

        it('should use the type of @OpenApiBody', () => {
            expect(new OpenApiOperationGenerator(options()).generateRequestBody(route(TodoController, 'rename'), undefined, schemaFactory)).toEqual({
                description: undefined,
                required: undefined,
                content: { 'application/json': { schema: { generated: 'string' }, examples: undefined } }
            });
        });

        it('should return the inferred body without @OpenApiBody', () => {
            const inferred = { content: {} };

            expect(new OpenApiOperationGenerator(options()).generateRequestBody(route(StatusController, 'get'), inferred, schemaFactory)).toBe(inferred);
        });
    });

    describe('with OpenApiDocumentGenerator', () => {
        const routes = [
            route(TodoController, 'find', HttpMethod.Get, '/todos/:id'),
            route(TodoController, 'create', HttpMethod.Post, '/todos'),
            route(TodoController, 'rename', HttpMethod.Put, '/todos/:id/name'),
            route(TodoController, 'internal', HttpMethod.Get, '/todos/internal'),
            route(InternalController, 'list', HttpMethod.Get, '/internal'),
            route(StatusController, 'get', HttpMethod.Get, '/status')
        ];
        const generate = (): any => JSON.parse(new OpenApiDocumentGenerator(options(), new ParameterGenerator()).generate(routes).toJson());

        it('should generate a valid document without the excluded routes', async () => {
            const document = generate();

            await expect(SwaggerParser.validate(structuredClone(document))).resolves.toBeDefined();
            expect(Object.keys(document.paths)).toEqual(['/todos/{id}', '/todos', '/todos/{id}/name', '/status']);
        });

        it('should document the operations, parameters, bodies and examples', () => {
            const document = generate();
            const find = document.paths['/todos/{id}'].get;

            expect(find).toEqual(expect.objectContaining({ summary: 'Find a todo', tags: ['Todos', 'Read'], deprecated: true }));
            expect(find.parameters.map((parameter: any) => parameter.name)).toEqual(['id', 'fields', 'X-Trace', 'session']);
            expect(find.parameters[1].schema).toEqual({ type: 'array', items: { type: 'string' } });
            expect(find.responses[200].content['application/json']).toEqual({
                schema: { $ref: '#/components/schemas/Todo' },
                examples: { simple: { summary: 'A todo', value: { task: 'Write' } } }
            });
            expect(find.responses[404].content['application/json']).toEqual({ examples: { missing: { value: { message: 'Not found' } } } });
            expect(document.paths['/todos/{id}/name'].put.requestBody.content['application/json'].schema).toEqual({ type: 'string', maxLength: 10 });
            expect(document.paths['/todos'].post.operationId).toBe('createTodo');
        });
    });
});
