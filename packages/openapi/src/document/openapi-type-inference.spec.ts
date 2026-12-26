import SwaggerParser from '@apidevtools/swagger-parser';
import { ParameterGenerator } from '@axisparkjs/engine';
import { Body, Get, HttpCode, HttpMethod, HttpStatusCode, Query, RouteDefinition } from '@axisparkjs/http';
import { OpenApiProperty } from '../decorators/openapi-property';
import { OpenApiResponse } from '../decorators/openapi-response';
import { OpenApiSchema } from '../decorators/openapi-schema';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { OpenApiDocumentGenerator } from './openapi-document-generator';
import { OpenApiTypeInference } from './openapi-type-inference';

enum Status {
    Pending = 'pending',
    Done = 'done'
}

enum Priority {
    Low = 1,
    High = 2
}

@OpenApiSchema({ description: 'An entity' })
class Entity {
    @OpenApiProperty({ type: 'string', format: 'uuid', readOnly: true, required: true })
    id: string;
}

@OpenApiSchema({ description: 'A task' })
class Task extends Entity {
    @OpenApiProperty({ enum: Status })
    status: Status;

    @OpenApiProperty({ enum: Priority, enumName: 'Priority' })
    priority: Priority;

    @OpenApiProperty({ type: 'number', format: 'float', multipleOf: 0.5, deprecated: true })
    estimate: number;

    @OpenApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
    labels: Record<string, string>;

    @OpenApiProperty({ type: 'object' })
    extra: Record<string, unknown>;

    @OpenApiProperty({ type: 'string', writeOnly: true, title: 'Secret' })
    secret: string;
}

@OpenApiSchema()
class Cat {
    @OpenApiProperty({ type: 'string', enum: ['cat'] })
    kind: 'cat';
}

@OpenApiSchema()
class Dog {
    @OpenApiProperty({ type: 'string', enum: ['dog'] })
    kind: 'dog';
}

@OpenApiSchema()
class Owner {
    @OpenApiProperty({
        type: Cat,
        oneOf: [{ type: Cat }, { type: Dog }],
        discriminator: { propertyName: 'kind', mapping: { cat: Cat, dog: '#/components/schemas/Dog' } }
    })
    pet: Cat | Dog;

    @OpenApiProperty({ type: 'string', anyOf: [{ type: 'string' }, { type: 'integer' }] })
    code: string | number;

    @OpenApiProperty({ type: 'string', allOf: [{ type: 'string', minLength: 1 }], discriminator: { propertyName: 'kind' } })
    name: string;

    @OpenApiProperty({ type: 'string', enum: ['a', 'b'] })
    letter: string;

    @OpenApiProperty({ type: Object as any, enum: [1.5, 2.5] })
    ratio: number;
}

@OpenApiSchema()
class Filter {
    @OpenApiProperty({ type: 'string' })
    text: string;
}

/* TypeScript emits the return type only for decorated methods, as the routes are. */
class TaskController {
    @Get()
    find(): Task {
        return new Task();
    }

    @HttpCode(HttpStatusCode.Accepted)
    @OpenApiResponse({ type: Owner })
    owner() {}

    @OpenApiResponse({ statusCode: 404, description: 'Not found' })
    count(): number {
        return 0;
    }

    @Get()
    async later(): Promise<Task> {
        return new Task();
    }

    search(@Query('filter') _filter: Filter, @Query('ids') _ids: string[], @Query('since') _since: Date) {}

    rename(@Body() _name: string) {}

    tag(@Body() _tags: string[]) {}

    raw(@Body() _body: object, @Query('options') _options: object) {}
}

const route = (propertyKey: string, httpMethod = HttpMethod.Get) =>
    new RouteDefinition(TaskController, propertyKey, httpMethod, `/${propertyKey}`, ['*'], ['*'], async () => {});

class ReturnTypes {
    @Get()
    text(): string {
        return '';
    }

    @Get()
    date(): Date {
        return new Date();
    }

    @Get()
    flag(): boolean {
        return true;
    }

    @Get()
    list(): string[] {
        return [];
    }

    @Get()
    plain(): Date[] | object {
        return {};
    }
}

describe('OpenApiTypeInference', () => {
    const inference = new OpenApiTypeInference();

    it('should infer the primitive return types', () => {
        expect(inference.returnType(ReturnTypes, 'text')).toBe('string');
        expect(inference.returnType(ReturnTypes, 'date')).toBe('string');
        expect(inference.returnType(ReturnTypes, 'flag')).toBe('boolean');
        expect(inference.returnType(ReturnTypes, 'list')).toBe('array');
        expect(inference.returnType(ReturnTypes, 'plain')).toBeUndefined();
    });

    it('should return the values of lists and TypeScript enums', () => {
        expect(inference.enumValues(['a', 1])).toEqual(['a', 1]);
        expect(inference.enumValues(Status)).toEqual(['pending', 'done']);
        expect(inference.enumValues(Priority)).toEqual([1, 2]);
    });

    it('should infer the type of the values of an enum', () => {
        expect(inference.enumType(['a'])).toBe('string');
        expect(inference.enumType([])).toBe('string');
        expect(inference.enumType([1, 2])).toBe('integer');
        expect(inference.enumType([1.5])).toBe('number');
    });

    it('should infer the return type of a method', () => {
        expect(inference.returnType(TaskController, 'find')).toBe(Task);
        expect(inference.returnType(TaskController, 'count')).toBe('number');
        expect(inference.returnType(TaskController, 'later')).toBeUndefined();
        expect(inference.returnType(TaskController, 'owner')).toBeUndefined();
    });

    it('should find the parent schema and the own properties', () => {
        expect(inference.parentSchema(Task)).toBe(Entity);
        expect(inference.parentSchema(Entity)).toBeUndefined();
        expect(inference.ownProperties(Task).map((property) => property.propertyKey)).not.toContain('id');
        expect(inference.allProperties(Task).map((property) => property.propertyKey)[0]).toBe('id');
    });
});

describe('OpenApiDocumentGenerator (type inference)', () => {
    const resolver = { resolve: () => undefined };
    const routes = ['find', 'owner', 'count', 'later', 'search']
        .map((name) => route(name))
        .concat([route('rename', HttpMethod.Put), route('tag', HttpMethod.Post), route('raw', HttpMethod.Post)]);
    const generate = (extra: Partial<OpenApiPluginOptions> = {}): any =>
        JSON.parse(
            new OpenApiDocumentGenerator({ info: { title: 'Test', version: '1' }, ...extra } as OpenApiPluginOptions, new ParameterGenerator())
                .generate(routes)
                .toJson()
        );

    beforeAll(() => {
        for (const parameter of ['query', 'body']) ParameterGenerator.registerParameter(parameter, resolver);
    });

    it('should generate a valid document', async () => {
        await expect(SwaggerParser.validate(generate())).resolves.toBeDefined();
    });

    it('should document a subclass with allOf and a reference to its parent', () => {
        const { schemas } = generate().components;

        expect(schemas.Entity).toEqual(
            expect.objectContaining({
                type: 'object',
                description: 'An entity',
                properties: { id: expect.objectContaining({ type: 'string', format: 'uuid', readOnly: true }) },
                required: ['id']
            })
        );
        expect(schemas.Task.description).toBe('A task');
        expect(schemas.Task.allOf[0]).toEqual({ $ref: '#/components/schemas/Entity' });
        expect(schemas.Task.allOf[1].properties).not.toHaveProperty('id');
    });

    it('should flatten the inherited properties with the flatten option', () => {
        const { schemas } = generate({ inheritance: 'flatten' }).components;

        expect(schemas.Task.allOf).toBeUndefined();
        expect(Object.keys(schemas.Task.properties)[0]).toBe('id');
        expect(schemas.Task.required).toEqual(['id']);
    });

    it('should document enums, formats and maps', () => {
        const { schemas } = generate().components;
        const properties = schemas.Task.allOf[1].properties;

        expect(properties.status).toEqual({ type: 'string', enum: ['pending', 'done'] });
        expect(properties.priority).toEqual({ $ref: '#/components/schemas/Priority' });
        expect(schemas.Priority).toEqual({ type: 'integer', enum: [1, 2] });
        expect(properties.estimate).toEqual({ type: 'number', format: 'float', multipleOf: 0.5, deprecated: true });
        expect(properties.labels).toEqual({ type: 'object', additionalProperties: { type: 'string' } });
        expect(properties.extra).toEqual({ type: 'object', additionalProperties: true });
        expect(properties.secret).toEqual({ type: 'string', writeOnly: true, title: 'Secret' });
    });

    it('should document compositions and discriminators', () => {
        const { schemas } = generate().components;

        expect(schemas.Owner.properties.pet).toEqual({
            oneOf: [{ $ref: '#/components/schemas/Cat' }, { $ref: '#/components/schemas/Dog' }],
            discriminator: { propertyName: 'kind', mapping: { cat: '#/components/schemas/Cat', dog: '#/components/schemas/Dog' } }
        });
        expect(schemas.Owner.properties.code).toEqual({ anyOf: [{ type: 'string' }, { type: 'integer' }] });
        expect(schemas.Owner.properties.name).toEqual({ allOf: [{ type: 'string', minLength: 1 }], discriminator: { propertyName: 'kind' } });
        expect(schemas.Owner.properties.letter).toEqual({ type: 'string', enum: ['a', 'b'] });
        expect(schemas.Owner.properties.ratio).toEqual({ type: 'number', enum: [1.5, 2.5] });
    });

    it('should infer the success response from the return type or a response without status code', () => {
        const { paths } = generate();

        expect(paths['/find'].get.responses).toEqual({
            200: { description: 'Ok', content: { 'application/json': { schema: { $ref: '#/components/schemas/Task' } } } }
        });
        expect(paths['/owner'].get.responses).toEqual({
            202: { description: 'Accepted', content: { 'application/json': { schema: { $ref: '#/components/schemas/Owner' } } } }
        });
        expect(paths['/count'].get.responses).toEqual({
            404: { description: 'Not found' },
            200: { description: 'Ok', content: { 'application/json': { schema: { type: 'number' } } } }
        });
        // A promise has no type to infer: the route keeps the default success response.
        expect(paths['/later'].get.responses).toEqual({ 200: { description: 'Ok' } });
    });

    it('should document object, array and date query parameters', () => {
        expect(generate().paths['/search'].get.parameters).toEqual([
            { name: 'filter', in: 'query', schema: { $ref: '#/components/schemas/Filter' }, style: 'deepObject', explode: true },
            { name: 'ids', in: 'query', schema: { type: 'array', items: {} }, style: 'form', explode: true },
            { name: 'since', in: 'query', schema: { type: 'string', format: 'date-time' } }
        ]);
    });

    it('should document primitive and array bodies as required', () => {
        const { paths } = generate();

        expect(paths['/rename'].put.requestBody).toEqual({ required: true, content: { 'application/json': { schema: { type: 'string' } } } });
        expect(paths['/tag'].post.requestBody).toEqual({ required: true, content: { 'application/json': { schema: { type: 'array', items: {} } } } });
        expect(paths['/raw'].post.requestBody).toBeUndefined();
        expect(paths['/raw'].post.parameters).toEqual([{ name: 'options', in: 'query', schema: {} }]);
    });
});
