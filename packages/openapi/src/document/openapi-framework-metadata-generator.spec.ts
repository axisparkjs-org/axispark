import SwaggerParser from '@apidevtools/swagger-parser';
import { Cache, NoRateLimit, NoTimeout, ParameterGenerator, RateLimit, Timeout } from '@axisparkjs/engine';
import {
    Body,
    CacheVary,
    HttpCode,
    HttpMethod,
    HttpPluginOptions,
    HttpStatusCode,
    RouteDefinition,
    UploadedFile,
    UploadedFiles,
    VersionType
} from '@axisparkjs/http';
import { OpenApiProperty } from '../decorators/openapi-property';
import { OpenApiResponse } from '../decorators/openapi-response';
import { OpenApiSchema } from '../decorators/openapi-schema';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { OpenApiDocumentGenerator } from './openapi-document-generator';
import { OpenApiFrameworkMetadataGenerator } from './openapi-framework-metadata-generator';

@OpenApiSchema()
class Upload {
    @OpenApiProperty({ type: 'string' })
    title: string;
}

@NoRateLimit()
class FilesController {
    @HttpCode(HttpStatusCode.NoContent)
    @Timeout(1000)
    remove() {}

    @RateLimit({ limit: 10 })
    @NoTimeout()
    @OpenApiResponse({ statusCode: 200, description: 'The file' })
    @OpenApiResponse({ statusCode: 429, description: 'Slow down' })
    find() {}

    @Cache()
    @CacheVary('accept-language')
    @OpenApiResponse({ statusCode: 200, description: 'The files' })
    list() {}

    upload(@UploadedFile('file') _file: UploadedFile, @Body() _body: Upload) {}

    uploadMany(@UploadedFiles('attachments') _files: UploadedFile[], @UploadedFiles() _others: UploadedFile[]) {}
}

@Cache()
@CacheVary()
class OtherController {
    list() {}
}

const route = (target: any, propertyKey: string, httpMethod = HttpMethod.Get, path = `/${propertyKey}`, versions = ['*']) =>
    new RouteDefinition(target, propertyKey, httpMethod, path, versions, ['*'], async () => {});

describe('OpenApiFrameworkMetadataGenerator', () => {
    const options = (extra: Partial<OpenApiPluginOptions> = {}) => ({ info: { title: 'Test', version: '1' }, ...extra }) as OpenApiPluginOptions;
    const httpOptions = (extra: Partial<HttpPluginOptions> = {}) => ({ rateLimit: true, timeout: false, version: false, ...extra }) as HttpPluginOptions;
    const resolver = { resolve: () => undefined };

    beforeAll(() => {
        for (const parameter of ['body', 'uploadedFile', 'uploadedFiles']) ParameterGenerator.registerParameter(parameter, resolver);
    });

    describe('generateResponses', () => {
        it('should add the success response of @HttpCode and the 408 of @Timeout', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options(), httpOptions());

            expect(generator.generateResponses(route(FilesController, 'remove', HttpMethod.Delete), undefined)).toEqual({
                204: { description: 'No Content' },
                408: { description: 'Request Timeout' }
            });
        });

        it('should add the default success response of the method', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options());

            expect(generator.generateResponses(route(OtherController, 'list', HttpMethod.Post), undefined)).toEqual({ 201: { description: 'Created' } });
        });

        it('should never replace a declared response', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options(), httpOptions());
            const declared = { 200: { description: 'The file' }, 429: { description: 'Slow down' } };

            expect(generator.generateResponses(route(FilesController, 'find'), declared)).toEqual(declared);
        });

        it('should add the 429 response to the rate limited routes', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options(), httpOptions());

            expect(generator.generateResponses(route(OtherController, 'list'), undefined)).toEqual(
                expect.objectContaining({
                    429: {
                        description: 'Too Many Requests',
                        headers: { 'Retry-After': { description: expect.any(String), schema: { type: 'integer', minimum: 1 } } }
                    }
                })
            );
            expect(generator.generateResponses(route(FilesController, 'list'), undefined)).not.toHaveProperty('429');
        });

        it('should not add the 429 response when the rate limit of the HTTP plugin is disabled', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options(), httpOptions({ rateLimit: false }));

            expect(generator.generateResponses(route(OtherController, 'list'), undefined)).not.toHaveProperty('429');
        });

        it('should add the 408 response to every route when the timeout of the HTTP plugin is enabled', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options(), httpOptions({ timeout: true }));

            expect(generator.generateResponses(route(OtherController, 'list'), undefined)).toHaveProperty('408');
            expect(generator.generateResponses(route(FilesController, 'find'), {})).not.toHaveProperty('408');
        });

        it('should add the Vary header to the success responses of the cached routes', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options());

            expect(generator.generateResponses(route(FilesController, 'list'), { 200: { description: 'The files' }, 404: { description: 'No' } })).toEqual({
                200: {
                    description: 'The files',
                    headers: { Vary: { description: expect.any(String), schema: { type: 'string', example: 'accept-language' } } }
                },
                404: { description: 'No' }
            });
            expect(generator.generateResponses(route(OtherController, 'list'), undefined)).toEqual({ 200: { description: 'Ok' } });
        });

        it('should not change the responses when frameworkResponses is false', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options({ frameworkResponses: false }), httpOptions());

            expect(generator.generateResponses(route(FilesController, 'remove'), undefined)).toBeUndefined();
        });
    });

    describe('generateMultipartRequestBody', () => {
        const parameters = (propertyKey: string) => new ParameterGenerator().generate(undefined, route(FilesController, propertyKey), false);

        it('should document the files and the other fields of the form', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options());

            expect(generator.generateMultipartRequestBody(parameters('upload'), { $ref: '#/components/schemas/Upload' })).toEqual({
                required: true,
                content: {
                    'multipart/form-data': {
                        schema: {
                            allOf: [
                                { $ref: '#/components/schemas/Upload' },
                                { type: 'object', properties: { file: { type: 'string', format: 'binary' } }, additionalProperties: undefined }
                            ]
                        }
                    }
                }
            });
        });

        it('should document the arrays of files, with or without a field', () => {
            const generator = new OpenApiFrameworkMetadataGenerator(options());
            const files = { type: 'array', items: { type: 'string', format: 'binary' } };

            expect(generator.generateMultipartRequestBody(parameters('uploadMany'))).toEqual({
                required: true,
                content: { 'multipart/form-data': { schema: { type: 'object', properties: { attachments: files }, additionalProperties: files } } }
            });
        });

        it('should return undefined without files or when frameworkResponses is false', () => {
            expect(new OpenApiFrameworkMetadataGenerator(options()).generateMultipartRequestBody(parameters('list'))).toBeUndefined();
            expect(
                new OpenApiFrameworkMetadataGenerator(options({ frameworkResponses: false })).generateMultipartRequestBody(parameters('upload'))
            ).toBeUndefined();
        });
    });

    describe('generatePaths', () => {
        const versioned = (versionOptions: HttpPluginOptions['versionOptions']) =>
            new OpenApiFrameworkMetadataGenerator(options(), httpOptions({ version: true, versionOptions }));

        it('should return the path without versioning', () => {
            expect(new OpenApiFrameworkMetadataGenerator(options()).generatePaths(route(OtherController, 'list'), '/list')).toEqual([{ path: '/list' }]);
        });

        it('should document one path per version in the URI', () => {
            const generator = versioned({ type: VersionType.Uri });
            const versionedRoute = route(OtherController, 'list', HttpMethod.Get, '/v:version/list', ['1', '2']);

            expect(generator.generatePaths(versionedRoute, '/v{version}/list')).toEqual([{ path: '/v1/list' }, { path: '/v2/list' }]);
            expect(generator.generatePaths(route(OtherController, 'list'), '/v{version}/list')).toEqual([
                { path: '/v{version}/list', versionParameter: expect.objectContaining({ name: 'version', in: 'path', required: true }) }
            ]);
            expect(generator.generatePaths(route(OtherController, 'list'), '/list')).toEqual([{ path: '/list' }]);
        });

        it('should document the version header', () => {
            const generator = versioned({ type: VersionType.Header, header: 'X-Version' });

            expect(generator.generatePaths(route(OtherController, 'list', HttpMethod.Get, '/list', ['1']), '/list')).toEqual([
                {
                    path: '/list',
                    versionParameter: {
                        name: 'X-Version',
                        in: 'header',
                        required: true,
                        description: 'The version of the route.',
                        schema: { type: 'string', enum: ['1'] }
                    }
                }
            ]);
        });

        it('should document the version of the media type', () => {
            const generator = versioned({ type: VersionType.MediaType, key: 'v' });

            expect(generator.generatePaths(route(OtherController, 'list', HttpMethod.Get, '/list', ['2']), '/list')[0].versionParameter).toEqual({
                name: 'Accept',
                in: 'header',
                required: false,
                description: expect.stringContaining('application/json;v=2'),
                schema: { type: 'string', enum: undefined }
            });
        });

        it('should not document a custom version', () => {
            const generator = versioned({ type: VersionType.Custom, resolver: () => '1' });

            expect(generator.generatePaths(route(OtherController, 'list', HttpMethod.Get, '/list', ['1']), '/list')).toEqual([{ path: '/list' }]);
        });
    });

    describe('with OpenApiDocumentGenerator', () => {
        it('should generate a valid document with every version of a route', async () => {
            const http = httpOptions({ version: true, versionOptions: { type: VersionType.Header, header: 'X-Version' } });
            const v1 = route(OtherController, 'list', HttpMethod.Get, '/list', ['1']);
            const v2 = route(FilesController, 'list', HttpMethod.Get, '/list', ['2']);
            const grouped = new RouteDefinition(v1.target, v1.propertyKey, v1.httpMethod, v1.path, v1.versions, ['*'], async () => {}, [v1, v2]);
            const generator = new OpenApiDocumentGenerator(options(), new ParameterGenerator(), http);

            const document: any = JSON.parse(generator.generate([grouped, route(FilesController, 'upload', HttpMethod.Post)]).toJson());

            await expect(SwaggerParser.validate(structuredClone(document))).resolves.toBeDefined();
            expect(document.paths['/list'].get.parameters).toEqual([
                expect.objectContaining({ name: 'X-Version', schema: { type: 'string', enum: ['1', '2'] } })
            ]);
            expect(document.paths['/upload'].post.requestBody.content).toHaveProperty('multipart/form-data');
            expect(document.components.schemas).toHaveProperty('Upload');
        });

        it('should document every version of the URI', () => {
            const http = httpOptions({ version: true, versionOptions: { type: VersionType.Uri } });
            const generator = new OpenApiDocumentGenerator(options(), new ParameterGenerator(), http);

            const document: any = generator.generate([route(OtherController, 'list', HttpMethod.Get, '/api/v:version/list', ['1', '2'])]).toObject();

            expect(Object.keys(document.paths)).toEqual(['/api/v1/list', '/api/v2/list']);
        });
    });
});
