import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { ParameterDefinition, RateLimitMetadata, TimeoutMetadata } from '@axisparkjs/engine';
import {
    CacheVaryMetadata,
    defaultStatusCode,
    HttpCodeMetadata,
    HttpParameter,
    HttpPluginOptions,
    HttpStatusCode,
    RouteDefinition,
    VersionType
} from '@axisparkjs/http';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';

/** A path of the OpenAPI document generated for a route, with the parameter that selects its version. */
export interface OpenApiVersionedPath {
    /** The path of the route, with the version of the URI already replaced. */
    path: string;
    /** The parameter that selects the version, or `undefined` when the route is not versioned or the version is in the path. */
    versionParameter?: OpenApiVersionParameter;
}

/** The OpenAPI Parameter Object that selects the version of a route. */
export interface OpenApiVersionParameter {
    name: string;
    in: 'header' | 'path';
    required: boolean;
    description: string;
    schema: { type: 'string'; enum?: string[] };
}

/**
 * Documents the metadata of other packages that changes how a route is called or what it answers: the status code of `@HttpCode()`, the
 * `429` of the rate limits, the `408` of the timeouts, the `Vary` header of `@CacheVary()`, the `multipart/form-data` bodies of the uploaded
 * files and the versions of the routes. The metadata is read from `MetadataKeys` and the options of the HTTP plugin.
 */
export class OpenApiFrameworkMetadataGenerator {
    constructor(
        private readonly options: OpenApiPluginOptions,
        private readonly httpOptions?: HttpPluginOptions
    ) {}

    /**
     * Adds the responses implied by the framework metadata to the declared responses of a route. A generated response is never added when
     * a response with the same status code is declared.
     * @param route The route to document.
     * @param declared The responses declared with `@OpenApiResponse()`.
     * @returns The responses of the operation.
     */
    generateResponses(route: RouteDefinition, declared: Record<string, any> | undefined): Record<string, any> | undefined {
        if (this.options.frameworkResponses === false) return declared;

        const responses: Record<string, any> = { ...declared };
        const hasSuccess = Object.keys(responses).some((statusCode) => statusCode === 'default' || statusCode.startsWith('2'));
        if (!hasSuccess) {
            const statusCode =
                Metadata.get<HttpCodeMetadata>(MetadataKeys.HTTP_CODE, route.target, route.propertyKey)?.statusCode ?? defaultStatusCode(route.httpMethod);
            responses[statusCode] = { description: this.describeStatusCode(statusCode) };
        }

        const vary = this.cacheVaryHeaders(route);
        if (vary) {
            for (const [statusCode, response] of Object.entries(responses)) {
                if (!statusCode.startsWith('2')) continue;
                responses[statusCode] = {
                    ...response,
                    headers: {
                        ...response.headers,
                        Vary: { description: 'The request headers that select the cached response.', schema: { type: 'string', example: vary.join(', ') } }
                    }
                };
            }
        }

        if (this.isRateLimited(route) && !responses[HttpStatusCode.TooManyRequests]) {
            responses[HttpStatusCode.TooManyRequests] = {
                description: 'Too Many Requests',
                headers: {
                    'Retry-After': { description: 'The seconds to wait before a new request.', schema: { type: 'integer', minimum: 1 } }
                }
            };
        }

        if (this.hasTimeout(route) && !responses[HttpStatusCode.RequestTimeout]) {
            responses[HttpStatusCode.RequestTimeout] = { description: 'Request Timeout' };
        }

        return Object.keys(responses).length > 0 ? responses : undefined;
    }

    /**
     * Generates the `multipart/form-data` request body of a route that receives uploaded files.
     * @param parameters The parameters of the route.
     * @param bodySchema The schema of the `@Body()` parameter, whose properties are the other fields of the form, if there is one.
     * @returns The request body, or `undefined` when the route does not receive files.
     */
    generateMultipartRequestBody(parameters: readonly ParameterDefinition[], bodySchema?: object): object | undefined {
        if (this.options.frameworkResponses === false) return undefined;

        const files = parameters.filter(
            (parameter) => parameter.parameter === HttpParameter.UploadedFile || parameter.parameter === HttpParameter.UploadedFiles
        );
        if (files.length === 0) return undefined;

        const binary = { type: 'string', format: 'binary' };
        const properties: Record<string, object> = {};
        let additionalProperties: object | undefined;
        for (const file of files) {
            const schema = file.parameter === HttpParameter.UploadedFile ? binary : { type: 'array', items: binary };
            if (file.field) properties[file.field] = schema;
            else additionalProperties = schema;
        }

        const filesSchema = { type: 'object', properties: Object.keys(properties).length > 0 ? properties : undefined, additionalProperties };
        return {
            required: true,
            content: {
                'multipart/form-data': {
                    schema: bodySchema ? { allOf: [bodySchema, filesSchema] } : filesSchema
                }
            }
        };
    }

    /**
     * Returns the paths of the OpenAPI document for a route, one per version when the version is in the URI.
     * @param route The route to document.
     * @param path The path of the route in the OpenAPI format.
     * @returns The paths of the route.
     */
    generatePaths(route: RouteDefinition, path: string): OpenApiVersionedPath[] {
        const versionOptions = this.httpOptions?.version ? this.httpOptions.versionOptions : undefined;
        const versions = (route.versions ?? []).filter((version) => version !== '*');
        if (!versionOptions) return [{ path }];

        switch (versionOptions.type) {
            case VersionType.Uri:
                if (!path.includes('{version}')) return [{ path }];
                if (versions.length === 0) return [{ path, versionParameter: this.versionParameter('version', 'path', versions) }];
                return versions.map((version) => ({ path: path.replace('{version}', version) }));
            case VersionType.Header:
                return [{ path, versionParameter: this.versionParameter(versionOptions.header, 'header', versions) }];
            case VersionType.MediaType:
                return [{ path, versionParameter: this.versionParameter('Accept', 'header', versions, versionOptions.key) }];
            default:
                return [{ path }];
        }
    }

    private versionParameter(name: string, location: 'header' | 'path', versions: string[], mediaTypeKey?: string): OpenApiVersionParameter {
        const description = mediaTypeKey
            ? `The version of the route, as the \`${mediaTypeKey}\` parameter of the media type, for example \`application/json;${mediaTypeKey}=${versions[0] ?? '1'}\`.`
            : 'The version of the route.';
        return {
            name,
            in: location,
            required: location === 'path' || (!mediaTypeKey && versions.length > 0),
            description,
            schema: { type: 'string', enum: versions.length > 0 && !mediaTypeKey ? [...versions] : undefined }
        };
    }

    private isRateLimited(route: RouteDefinition): boolean {
        if (!this.httpOptions?.rateLimit) return false;
        const classMetadata = Metadata.get<RateLimitMetadata>(MetadataKeys.RATE_LIMIT, route.target);
        const methodMetadata = Metadata.get<RateLimitMetadata>(MetadataKeys.RATE_LIMIT, route.target, route.propertyKey);
        if (methodMetadata) return !methodMetadata.disabled;
        return !classMetadata?.disabled;
    }

    private hasTimeout(route: RouteDefinition): boolean {
        const metadata = [
            Metadata.get<TimeoutMetadata>(MetadataKeys.TIMEOUT, route.target, route.propertyKey),
            Metadata.get<TimeoutMetadata>(MetadataKeys.TIMEOUT, route.target)
        ].find((item) => item !== undefined && (item.disabled || item.time !== undefined));
        if (metadata) return !metadata.disabled && (metadata.time as number) > 0;
        return this.httpOptions?.timeout === true;
    }

    private cacheVaryHeaders(route: RouteDefinition): string[] | undefined {
        const cached = Metadata.has(MetadataKeys.CACHE, route.target, route.propertyKey) || Metadata.has(MetadataKeys.CACHE, route.target);
        if (!cached) return undefined;
        const metadata =
            Metadata.get<CacheVaryMetadata>(MetadataKeys.CACHE_VARY, route.target, route.propertyKey) ??
            Metadata.get<CacheVaryMetadata>(MetadataKeys.CACHE_VARY, route.target);
        return metadata && metadata.headers.length > 0 ? metadata.headers : undefined;
    }

    private describeStatusCode(statusCode: number): string {
        const name = HttpStatusCode[statusCode] as string | undefined;
        return name ? name.replace(/([a-z])([A-Z])/g, '$1 $2') : `Response ${statusCode}`;
    }
}
