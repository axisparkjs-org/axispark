import { ParameterDefinition, ParameterGenerator, ParseInt, ParseUuid, Pipe, ValidateSchema, Default } from '@axisparkjs/engine';
import { Body, Get, Path, Post, Query, RouteDefinition } from '@axisparkjs/http';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { OpenApiProperty } from '../decorators/openapi-property';
import { OpenApiSchema } from '../decorators/openapi-schema';
import { OpenApiConstraintsGenerator } from './openapi-constraints-generator';
import { OpenApiDocumentGenerator } from './openapi-document-generator';

class Address {}

@OpenApiSchema()
class CreateTodo {
    @OpenApiProperty({ type: 'string', description: 'The title' })
    @IsString()
    @MaxLength(50)
    title: string;

    @OpenApiProperty({ type: 'number', maximum: 10 })
    @IsInt()
    @Min(1)
    @IsOptional()
    priority?: number;

    @OpenApiProperty({ type: Address })
    @IsString()
    address: Address;

    @IsString()
    notes: string;
}

class TodosController {
    @Get(':id')
    get(@Path('id') @Pipe(ParseUuid()) _id: string, @Query('page') @Pipe(Default(1), ParseInt()) _page: number, @Query('q') _q: string) {}

    @Post()
    create(@Body() @Pipe(ValidateSchema()) _todo: CreateTodo) {}

    @Post('raw')
    raw(@Body() _todo: CreateTodo) {}
}

describe('OpenApiConstraintsGenerator', () => {
    beforeAll(() => {
        // The HttpPlugin registers the resolvers of the HTTP parameters when it starts.
        for (const parameter of ['body', 'path', 'query']) ParameterGenerator.registerParameter(parameter, { resolve: jest.fn() });
    });

    const parameterDefinition = (parameterIndex: number) =>
        ParameterDefinition.fromMetadata({ target: TodosController, propertyKey: 'get', parameterIndex, parameter: 'query' } as any);

    it('should add the pipe constraints to a parameter and keep a required path parameter', () => {
        const generator = new OpenApiConstraintsGenerator();

        expect(generator.parameter(parameterDefinition(0), { name: 'id', in: 'path', schema: { type: 'string' }, required: true })).toEqual({
            name: 'id',
            in: 'path',
            schema: { type: 'string', format: 'uuid' },
            required: true
        });
        expect(generator.parameter(parameterDefinition(1), { name: 'page', in: 'query', schema: { type: 'number' } })).toEqual({
            name: 'page',
            in: 'query',
            schema: { type: 'integer', default: 1 },
            required: undefined
        });
    });

    it('should merge the validator constraints, with the documented values first', () => {
        const generator = new OpenApiConstraintsGenerator();
        const schema = generator.schema(CreateTodo, {
            type: 'object',
            properties: {
                title: { type: 'string', description: 'The title', minLength: undefined },
                priority: { type: 'number', maximum: 10 },
                address: { $ref: '#/A' }
            },
            required: ['title']
        });

        expect(schema).toEqual({
            type: 'object',
            properties: {
                title: { type: 'string', description: 'The title', maxLength: 50 },
                priority: { type: 'integer', minimum: 1, maximum: 10 },
                address: { $ref: '#/A' },
                notes: { type: 'string' }
            },
            required: ['title', 'address', 'notes']
        });
    });

    it('should keep the schema of a class without validators', () => {
        const generated = { type: 'object', properties: { a: { type: 'string' } } };

        expect(new OpenApiConstraintsGenerator().schema(Address, generated)).toBe(generated);
    });

    it('should not set required when nothing is required', () => {
        class Optional {
            @IsOptional() @IsString() name?: string;
        }

        expect(new OpenApiConstraintsGenerator().schema(Optional, { type: 'object' })).toEqual({
            type: 'object',
            properties: { name: { type: 'string' } },
            required: undefined
        });
    });

    it('should return everything unchanged when it is disabled', () => {
        const generator = new OpenApiConstraintsGenerator(false);
        const parameter = { name: 'id', in: 'path', schema: { type: 'string' } };
        const schema = { type: 'object' };

        expect(generator.parameter(parameterDefinition(0), parameter)).toBe(parameter);
        expect(generator.schema(CreateTodo, schema)).toBe(schema);
        expect(generator.bodyRequired(parameterDefinition(0))).toBeUndefined();
    });

    it('should document the constraints in the generated document', () => {
        const route = (propertyKey: string, path: string, httpMethod: string) =>
            ({ target: TodosController, propertyKey, path, httpMethod }) as unknown as RouteDefinition;
        const generator = new OpenApiDocumentGenerator({ info: { title: 'Todos', version: '1' } } as any, new ParameterGenerator());

        const document = generator
            .generate([route('get', '/todos/:id', 'get'), route('create', '/todos', 'post'), route('raw', '/todos/raw', 'post')])
            .toObject() as any;

        expect(document.paths['/todos/{id}'].get.parameters).toEqual([
            { name: 'id', in: 'path', schema: { type: 'string', format: 'uuid' }, required: true },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'q', in: 'query', schema: { type: 'string' } }
        ]);
        expect(document.paths['/todos'].post.requestBody.required).toBe(true);
        expect(document.paths['/todos/raw'].post.requestBody.required).toBeUndefined();
        expect(document.components.schemas.CreateTodo.properties.notes).toEqual({ type: 'string' });
        expect(document.components.schemas.CreateTodo.required).toEqual(['title', 'address', 'notes']);
    });

    it('should not infer the constraints with inferConstraints false', () => {
        const generator = new OpenApiDocumentGenerator({ info: { title: 'Todos', version: '1' }, inferConstraints: false } as any, new ParameterGenerator());

        const document = generator.generate([{ target: TodosController, propertyKey: 'get', path: '/todos/:id', httpMethod: 'get' } as any]).toObject() as any;

        expect(document.paths['/todos/{id}'].get.parameters[1]).toEqual({ name: 'page', in: 'query', schema: { type: 'number' } });
    });
});
