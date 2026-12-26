import SwaggerParser from '@apidevtools/swagger-parser';
import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { ParameterGenerator } from '@axisparkjs/engine';
import { HttpMethod, RouteDefinition } from '@axisparkjs/http';
import { OpenApiResponse } from '../decorators/openapi-response';
import { OpenApiSecurity } from '../decorators/openapi-security';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { OpenApiDocumentGenerator } from './openapi-document-generator';
import { OpenApiSecurityGenerator } from './openapi-security-generator';

/* `@Secured()` of `@axisparkjs/security` only defines this metadata. */
const Secured = (): ClassDecorator & MethodDecorator => (target: object, propertyKey?: string | symbol) => {
    if (propertyKey !== undefined) Metadata.define(MetadataKeys.SECURED, { policies: [] }, target, propertyKey);
    else Metadata.define(MetadataKeys.SECURED, { policies: [] }, target);
};

@Secured()
class ReportsController {
    list() {}

    @OpenApiSecurity([{ apiKey: [] }])
    export() {}

    @OpenApiSecurity([])
    preview() {}

    @OpenApiResponse({ statusCode: 401, description: 'Missing token' })
    summary() {}
}

class PublicController {
    list() {}

    @Secured()
    mine() {}
}

@OpenApiSecurity([{ oauth: ['read:files'] }])
class FilesController {
    list() {}
}

const route = (target: any, propertyKey: string, path = `/${propertyKey}`) =>
    new RouteDefinition(target, propertyKey, HttpMethod.Get, path, ['*'], ['*'], async () => {});

describe('OpenApiSecurityGenerator', () => {
    const securitySchemes = {
        bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
        oauth: { type: 'oauth2', flows: { clientCredentials: { tokenUrl: 'https://example.com/token', scopes: { 'read:files': 'Read files' } } } }
    } as const;
    const options = (extra: Partial<OpenApiPluginOptions> = {}) =>
        ({ info: { title: 'Test', version: '1' }, securitySchemes, ...extra }) as OpenApiPluginOptions;

    describe('generateSchemes', () => {
        it('should return the configured schemes', () => {
            expect(new OpenApiSecurityGenerator(options()).generateSchemes()).toBe(securitySchemes);
        });

        it('should return undefined without schemes', () => {
            expect(new OpenApiSecurityGenerator(options({ securitySchemes: undefined })).generateSchemes()).toBeUndefined();
            expect(new OpenApiSecurityGenerator(options({ securitySchemes: {} })).generateSchemes()).toBeUndefined();
        });
    });

    describe('generate', () => {
        const unauthorized = { 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' } };

        it('should require any configured scheme on a route secured by its class', () => {
            expect(new OpenApiSecurityGenerator(options()).generate(route(ReportsController, 'list'))).toEqual({
                security: [{ bearer: [] }, { apiKey: [] }, { oauth: [] }],
                responses: unauthorized
            });
        });

        it('should use the defaultSecurity option', () => {
            const generator = new OpenApiSecurityGenerator(options({ defaultSecurity: [{ bearer: [] }] }));

            expect(generator.generate(route(PublicController, 'mine')).security).toEqual([{ bearer: [] }]);
        });

        it('should use the requirements of @OpenApiSecurity on a method', () => {
            expect(new OpenApiSecurityGenerator(options()).generate(route(ReportsController, 'export')).security).toEqual([{ apiKey: [] }]);
        });

        it('should use the requirements of @OpenApiSecurity on a class, also on routes without @Secured', () => {
            expect(new OpenApiSecurityGenerator(options()).generate(route(FilesController, 'list'))).toEqual({
                security: [{ oauth: ['read:files'] }],
                responses: {}
            });
        });

        it('should document a secured route as public with an empty @OpenApiSecurity', () => {
            expect(new OpenApiSecurityGenerator(options()).generate(route(ReportsController, 'preview'))).toEqual({ security: [], responses: {} });
        });

        it('should not document the security of a public route', () => {
            expect(new OpenApiSecurityGenerator(options()).generate(route(PublicController, 'list'))).toEqual({ security: undefined, responses: {} });
        });

        it('should not document requirements without schemes, but keep the responses', () => {
            expect(new OpenApiSecurityGenerator(options({ securitySchemes: undefined })).generate(route(ReportsController, 'list'))).toEqual({
                security: undefined,
                responses: unauthorized
            });
        });

        it('should not document the responses when securedResponses is false', () => {
            expect(new OpenApiSecurityGenerator(options({ securedResponses: false })).generate(route(ReportsController, 'list')).responses).toEqual({});
        });
    });

    describe('with OpenApiDocumentGenerator', () => {
        const routes = [
            route(ReportsController, 'list', '/reports'),
            route(ReportsController, 'export', '/reports/export'),
            route(ReportsController, 'summary', '/reports/summary'),
            route(PublicController, 'list', '/public')
        ];
        const generate = (extra: Partial<OpenApiPluginOptions> = {}): any =>
            JSON.parse(new OpenApiDocumentGenerator(options(extra), new ParameterGenerator()).generate(routes).toJson());

        it('should generate a valid document with the security schemes and requirements', async () => {
            const document = generate();

            await expect(SwaggerParser.validate(structuredClone(document))).resolves.toBeDefined();
            expect(document.security).toBeUndefined();
            expect(document.components.securitySchemes).toEqual(securitySchemes);
            expect(document.paths['/reports'].get.security).toEqual([{ bearer: [] }, { apiKey: [] }, { oauth: [] }]);
            expect(document.paths['/reports/export'].get.security).toEqual([{ apiKey: [] }]);
            expect(document.paths['/public'].get.security).toBeUndefined();
        });

        it('should never override a response declared with @OpenApiResponse', () => {
            const document = generate();

            expect(document.paths['/reports/summary'].get.responses[401]).toEqual({ description: 'Missing token' });
            expect(document.paths['/reports/summary'].get.responses[403]).toEqual({ description: 'Forbidden' });
            expect(document.paths['/public'].get.responses?.[401]).toBeUndefined();
        });

        it('should not add security to the document without schemes', () => {
            const document = generate({ securitySchemes: undefined });

            expect(document.components.securitySchemes).toBeUndefined();
            expect(document.paths['/reports'].get.security).toBeUndefined();
        });
    });
});
