import SwaggerParser from '@apidevtools/swagger-parser';
import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { ParameterGenerator } from '@axisparkjs/engine';
import { Body, Controller, Delete, Get, HttpCode, HttpMethod, HttpStatusCode, Path, Post, Query, RouteDefinition } from '@axisparkjs/http';
import { OpenApiProperty } from '../decorators/openapi-property';
import { OpenApiResponse } from '../decorators/openapi-response';
import { OpenApiSchema } from '../decorators/openapi-schema';
import { OpenApiPropertyMetadata } from '../metadata/openapi-property-metadata';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { OpenApiDocumentGenerator } from './openapi-document-generator';

@OpenApiSchema()
class Parent {
    @OpenApiProperty({ type: 'string', required: true, nullable: true, name: 'custom' })
    a: string;
}

@OpenApiSchema()
class Child extends Parent {
    @OpenApiProperty({ type: 'string' })
    b: string;
}

@OpenApiSchema()
class Measure {
    @OpenApiProperty({ type: 'number', minimum: 0, exclusiveMinimum: true, maximum: 10, exclusiveMaximum: false })
    legacy: number;

    @OpenApiProperty({ type: 'integer', exclusiveMinimum: 1, exclusiveMaximum: 5 })
    modern: number;

    @OpenApiProperty({ type: 'string', enum: ['a', 'b'], nullable: true })
    letter: string | null;

    @OpenApiProperty({ type: Child, nullable: true })
    child: Child | null;

    @OpenApiProperty()
    createdAt: Date;

    @OpenApiProperty({ type: 'array' })
    tags: string[];

    @OpenApiProperty()
    parent: Parent;
}

@Controller('measures')
class MeasureController {
    @Get(':id')
    @OpenApiResponse({ statusCode: 200, type: Measure })
    @OpenApiResponse(404)
    find(@Path('id') _id: string, @Query('since') _since: Date) {}

    @Post()
    create(@Body() _measure: Measure) {}

    @Delete(':id')
    @HttpCode(HttpStatusCode.Accepted)
    remove(@Path('id') _id: string) {}
}

/* A controller of another module with the same class name. */
const MeasureOtherController = (() => {
    @Controller('other')
    class MeasureController {
        @Get()
        find() {}
    }
    return MeasureController;
})();

const route = (target: any, propertyKey: string, httpMethod: HttpMethod, path: string) =>
    new RouteDefinition(target, propertyKey, httpMethod, path, ['*'], ['*'], async () => {});

describe('OpenApiDocumentGenerator (OpenAPI 3.1 documents)', () => {
    const options = { info: { title: 'Measures', version: '1.0.0' } } as OpenApiPluginOptions;
    const resolver = { resolve: () => undefined };
    const routes = [
        route(MeasureController, 'find', HttpMethod.Get, '/api/measures/:id'),
        route(MeasureController, 'create', HttpMethod.Post, '/api/measures'),
        route(MeasureController, 'remove', HttpMethod.Delete, '/api/measures/:id'),
        route(MeasureOtherController, 'find', HttpMethod.Get, '/api/measures-other')
    ];
    let generator: OpenApiDocumentGenerator;

    beforeAll(() => {
        for (const parameter of ['path', 'query', 'body']) ParameterGenerator.registerParameter(parameter, resolver);
    });

    beforeEach(() => {
        generator = new OpenApiDocumentGenerator(options, new ParameterGenerator());
    });

    const generate = (): any => JSON.parse(generator.generate(routes).toJson());

    it('should generate a valid OpenAPI 3.1 document', async () => {
        await expect(SwaggerParser.validate(generate())).resolves.toBeDefined();
    });

    it('should not leak the properties of a subclass into its parent class', () => {
        const parentProperties = Metadata.get<OpenApiPropertyMetadata[]>(MetadataKeys.OPENAPI_PROPERTY, Parent) ?? [];
        const childProperties = Metadata.get<OpenApiPropertyMetadata[]>(MetadataKeys.OPENAPI_PROPERTY, Child) ?? [];

        expect(parentProperties.map((property) => property.propertyKey)).toEqual(['a']);
        expect(childProperties.map((property) => property.propertyKey)).toEqual(['a', 'b']);
    });

    it('should document nullable values and required properties as in OpenAPI 3.1', () => {
        const { schemas } = generate().components;

        expect(schemas.Parent).toEqual({ type: 'object', properties: { custom: { type: ['string', 'null'] } }, required: ['custom'] });
        expect(schemas.Measure.properties.letter).toEqual({ type: ['string', 'null'], enum: ['a', 'b', null] });
        expect(schemas.Measure.properties.child).toEqual({ anyOf: [{ $ref: '#/components/schemas/Child' }, { type: 'null' }] });
    });

    it('should document numeric exclusive limits', () => {
        const { properties } = generate().components.schemas.Measure;

        expect(properties.legacy).toEqual({ type: 'number', exclusiveMinimum: 0, maximum: 10 });
        expect(properties.modern).toEqual({ type: 'integer', exclusiveMinimum: 1, exclusiveMaximum: 5 });
    });

    it('should document dates with the date-time format', () => {
        const document = generate();

        expect(document.components.schemas.Measure.properties.createdAt).toEqual({ type: 'string', format: 'date-time' });
        expect(document.paths['/api/measures/{id}'].get.parameters).toContainEqual({
            name: 'since',
            in: 'query',
            schema: { type: 'string', format: 'date-time' }
        });
    });

    it('should document an array without items', () => {
        expect(generate().components.schemas.Measure.properties.tags).toEqual({ type: 'array' });
    });

    it('should generate the same document on every call and keep the custom names', () => {
        const first = generate();
        const second = generate();

        expect(second).toEqual(first);
        expect(Object.keys(second.components.schemas).sort()).toEqual(['Child', 'Measure', 'Parent']);
        // The subclass references its parent with allOf, which keeps the custom name of the inherited property.
        expect(second.components.schemas.Parent.properties).toHaveProperty('custom');
        expect(second.components.schemas.Child.allOf[0]).toEqual({ $ref: '#/components/schemas/Parent' });
    });

    it('should generate unique operation ids', () => {
        const { paths } = generate();

        expect(paths['/api/measures/{id}'].get.operationId).toBe('measure-find');
        expect(paths['/api/measures-other'].get.operationId).toBe('measure-find-2');
    });

    it('should generate default responses and descriptions from the framework metadata', () => {
        const { paths } = generate();

        expect(paths['/api/measures/{id}'].get.responses[404]).toEqual({ description: 'Not Found' });
        expect(paths['/api/measures'].post.responses).toEqual({ 201: { description: 'Created' } });
        expect(paths['/api/measures/{id}'].delete.responses).toEqual({ 202: { description: 'Accepted' } });
    });

    it('should document every candidate of a grouped route', () => {
        const first = route(MeasureController, 'create', HttpMethod.Post, '/api/measures');
        const second = route(MeasureOtherController, 'find', HttpMethod.Get, '/api/measures-other');
        const grouped = new RouteDefinition(first.target, first.propertyKey, first.httpMethod, first.path, ['*'], ['*'], async () => {}, [first, second]);

        const document: any = generator.generate([grouped]).toObject();

        expect(Object.keys(document.paths)).toEqual(['/api/measures', '/api/measures-other']);
    });
});
