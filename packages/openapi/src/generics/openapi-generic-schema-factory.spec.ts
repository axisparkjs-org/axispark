import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { ParameterGenerator } from '@axisparkjs/engine';
import { Get, RouteDefinition } from '@axisparkjs/http';
import { OpenApiProperty } from '../decorators/openapi-property';
import { OpenApiResponse } from '../decorators/openapi-response';
import { OpenApiSchema } from '../decorators/openapi-schema';
import { OpenApiDocumentGenerator } from '../document/openapi-document-generator';
import { OpenApiSchemaMetadata } from '../metadata/openapi-schema-metadata';
import { OpenApiGenericError } from './openapi-generic-error';
import { OpenApiGeneric, OpenApiGenericOf, OpenApiGenericSchemaFactory } from './openapi-generic-schema-factory';

@OpenApiSchema({ description: 'A todo' })
class Todo {
    @OpenApiProperty({ type: 'string' })
    task: string;
}

@OpenApiSchema({ name: 'UserView' })
class User {
    @OpenApiProperty({ type: 'string' })
    name: string;
}

@OpenApiSchema({ description: 'A page of items' })
class Page<T> {
    @OpenApiProperty({ type: 'array', items: [{ type: OpenApiGeneric('T') }] })
    items: T[];

    @OpenApiProperty({ type: 'number', description: 'The total of items' })
    total: number;
}

@OpenApiSchema()
class Envelope<T, M> {
    @OpenApiProperty({ type: OpenApiGeneric('T') })
    data: T;

    @OpenApiProperty({ type: OpenApiGeneric('M') })
    meta: M;

    @OpenApiProperty({ type: 'array', items: [{ type: 'array', items: [{ type: OpenApiGeneric('T') }] }] })
    matrix: T[][];
}

describe('OpenApiGenericSchemaFactory', () => {
    it('should return the same placeholder for the same name', () => {
        expect(OpenApiGeneric('T')).toBe(OpenApiGeneric('T'));
        expect(OpenApiGeneric('T')).not.toBe(OpenApiGeneric('U'));
        expect(OpenApiGeneric('T').name).toBe('GenericT');
    });

    it('should name the schemas after the wrapper and the arguments, in the order the wrapper uses them', () => {
        expect(OpenApiGenericOf(Page, { T: Todo }).name).toBe('PageTodo');
        expect(OpenApiGenericOf(Page, { T: User }).name).toBe('PageUserView');
        expect(OpenApiGenericOf(Page, { T: 'string' }).name).toBe('PageString');
        expect(OpenApiGenericOf(Envelope, { M: 'integer', T: Todo }).name).toBe('EnvelopeTodoInteger');
        expect(OpenApiGenericOf(Page, { U: 'number', T: Todo, A: 'string' }).name).toBe('PageTodoStringNumber');
        expect(OpenApiGenericOf(Page, { T: OpenApiGenericOf(Envelope, { T: Todo, M: 'boolean' }) }).name).toBe('PageEnvelopeTodoBoolean');
    });

    it('should reuse the schema of the same wrapper and arguments', () => {
        expect(OpenApiGenericOf(Page, { T: Todo })).toBe(OpenApiGenericSchemaFactory.of(Page, { T: Todo }));
        expect(OpenApiGenericOf(Envelope, { T: Todo, M: 'string' })).toBe(OpenApiGenericOf(Envelope, { M: 'string', T: Todo }));
        expect(OpenApiGenericOf(Page, { T: Todo })).not.toBe(OpenApiGenericOf(Page, { T: User }));
    });

    it('should copy the schema metadata of the wrapper with the new name', () => {
        const schema = OpenApiGenericOf(Page, { T: Todo });

        expect(Metadata.get<OpenApiSchemaMetadata>(MetadataKeys.OPENAPI_SCHEMA, schema)).toEqual({
            target: schema,
            type: schema,
            name: 'PageTodo',
            description: 'A page of items'
        });
    });

    it('should name a wrapper without schema metadata after its class', () => {
        class Box<T> {
            @OpenApiProperty({ type: OpenApiGeneric('T') })
            value: T;
        }

        expect(OpenApiGenericOf(Box, { T: Todo }).name).toBe('BoxTodo');
    });

    it('should create a schema without properties for a wrapper without them', () => {
        class Empty {}

        expect(Metadata.get(MetadataKeys.OPENAPI_PROPERTY, OpenApiGenericOf(Empty, { T: Todo }))).toEqual([]);
    });

    it('should fail when a parameter has no type', () => {
        expect(() => OpenApiGenericOf(Envelope, { T: Todo })).toThrow(
            new OpenApiGenericError("The generic parameter 'M' has no type: pass it to OpenApiGenericOf.")
        );
    });

    it('should generate the concrete schemas in the document', () => {
        class TodosController {
            @Get()
            @OpenApiResponse({ statusCode: 200, type: OpenApiGenericOf(Page, { T: Todo }) })
            list() {}

            @Get('envelope')
            @OpenApiResponse({ statusCode: 200, type: OpenApiGenericOf(Envelope, { T: Todo, M: 'string' }) })
            envelope() {}

            @Get('again')
            @OpenApiResponse({ statusCode: 200, type: OpenApiGenericOf(Page, { T: Todo }) })
            again() {}
        }
        const route = (propertyKey: string, path: string) => ({ target: TodosController, propertyKey, path, httpMethod: 'get' }) as unknown as RouteDefinition;

        const document = new OpenApiDocumentGenerator({ info: { title: 'Todos', version: '1' } } as any, new ParameterGenerator())
            .generate([route('list', '/todos'), route('envelope', '/todos/envelope'), route('again', '/todos/again')])
            .toObject() as any;

        const ref = (path: string) => document.paths[path].get.responses['200'].content['application/json'].schema.$ref;
        expect(ref('/todos')).toBe('#/components/schemas/PageTodo');
        expect(ref('/todos/again')).toBe('#/components/schemas/PageTodo');
        expect(document.components.schemas.PageTodo).toMatchObject({
            description: 'A page of items',
            properties: { items: { type: 'array', items: { $ref: '#/components/schemas/Todo' } }, total: { type: 'number' } }
        });
        expect(document.components.schemas.EnvelopeTodoString.properties).toMatchObject({
            data: { $ref: '#/components/schemas/Todo' },
            meta: { type: 'string' },
            matrix: { type: 'array' }
        });
        expect(document.components.schemas.Todo).toBeDefined();
        expect(document.components.schemas.Page).toBeUndefined();
    });
});
