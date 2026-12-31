import { PluginOptions } from '@axisparkjs/core';
import { HttpContext } from '@axisparkjs/http';
import { OpenApiUi } from '../ui/openapi-ui';
import { OpenApiSecurityRequirement, OpenApiSecurityScheme } from '../types/openapi-security-scheme';

/**
 * Interface representing the options for configuring the OpenAPI plugin.
 */
export interface OpenApiPluginOptions extends PluginOptions {
    /**
     * Information about the API.
     */
    info: {
        title: string;
        version: string;
        description?: string;
        termsOfService?: string;
        contact?: {
            name?: string;
            url?: string;
            email?: string;
        };
        license?: {
            name: string;
            url?: string;
            identifier?: string;
        };
        summary?: string;
        externalDocs?: {
            description?: string;
            url: string;
        };
        tags?: {
            name: string;
            description?: string;
        }[];
        servers?: {
            url: string;
            description?: string;
        }[];
    };
    /**
     * If true, the OpenAPI plugin will use the global prefix for the documentation routes. If false, it will not use the global prefix.
     */
    globalPrefix?: boolean;
    /**
     * Url path for the OpenAPI documentation.
     */
    docsUrl?: string;
    /**
     * Url path for the OpenAPI JSON document.
     */
    jsonDocumentUrl?: string;
    /**
     * Url path for the OpenAPI YAML document.
     */
    yamlDocumentUrl?: string;
    /**
     * If true, the OpenAPI plugin will expose the JSON document as a REST endpoint.
     */
    exposeJson?: boolean;
    /**
     * If true, the OpenAPI plugin will expose the YAML document as a REST endpoint.
     */
    exposeYaml?: boolean;
    /**
     * Writes the document to files when the plugin is registered, for example only in development: a path (`.yaml` or `.yml` for YAML,
     * JSON otherwise) or one path per format. The paths are relative to the current working directory.
     */
    outputFile?: string | { json?: string; yaml?: string };
    /**
     * Changes the generated document before it is served or written: add vendor extensions or paths, sort, etc. It receives the document
     * as an object and returns the document to use.
     */
    transformDocument?: (document: Record<string, any>) => Record<string, any>;
    /**
     * If false, the plugin does not generate the document and serves no route, for example in production. Defaults to `true`.
     */
    enabled?: boolean;
    /**
     * Allows a request to the documentation routes (the documents and the UI). A request that is not allowed gets a `401` response.
     * By default, every request is allowed.
     */
    secured?: (context: Pick<HttpContext, 'request' | 'response' | 'session'>) => boolean | Promise<boolean>;
    /**
     * The tool of the documentation page: `swagger` (Swagger UI), `scalar` or `redoc`. `false`, the default, serves no page.
     */
    ui?: OpenApiUi | false;
    /**
     * Url path of the documentation page, after `docsUrl`. Defaults to `docs`.
     */
    uiUrl?: string;
    /**
     * Options passed to the tool of the documentation page, for example `{ docExpansion: 'none' }` for Swagger UI.
     */
    uiOptions?: Record<string, unknown>;
    /**
     * The base URL of self-hosted assets of the tool, instead of the CDN. It must serve `swagger-ui.css` and `swagger-ui-bundle.js`
     * (Swagger UI), `standalone.js` (Scalar) or `redoc.standalone.js` (Redoc).
     */
    uiAssetsUrl?: string;
    /**
     * How a schema class that extends another schema class is documented. `allOf`: with `allOf`, a `$ref` to the schema of the parent class
     * and its own properties. `flatten`: with every property, its own and the inherited ones. Defaults to `allOf`.
     */
    inheritance?: 'allOf' | 'flatten';
    /**
     * If true, the operations without a summary of `@OpenApiOperation()` get a generated one: `<METHOD> <path> <Class>.<method>`. If false,
     * they have no summary. Defaults to `true`.
     */
    defaultSummary?: boolean;
    /**
     * If true, the operations without `@OpenApiTags()` are tagged with the name of their controller without the `Controller` suffix.
     * Defaults to `true`.
     */
    defaultTags?: boolean;
    /**
     * If true, the document includes what the metadata of the framework implies: the success response of `@HttpCode()`, the `429` response
     * of the rate limited routes, the `408` response of the routes with a timeout, the `Vary` header of `@CacheVary()`, the
     * `multipart/form-data` request bodies of the routes with uploaded files and the versions of the routes. A response declared with
     * `@OpenApiResponse()` is never replaced. Defaults to `true`.
     */
    frameworkResponses?: boolean;
    /**
     * The security schemes of the API, written to `components.securitySchemes`. The keys are the names that the security requirements reference.
     */
    securitySchemes?: Record<string, OpenApiSecurityScheme>;
    /**
     * The security requirements of the routes protected with `@Secured()` that do not set their own with `@OpenApiSecurity()`.
     * By default, any of the schemes of `securitySchemes`.
     */
    defaultSecurity?: OpenApiSecurityRequirement[];
    /**
     * If true, the routes protected with `@Secured()` document the `401` and `403` responses, unless they declare them with `@OpenApiResponse()`.
     * Defaults to `true`.
     */
    securedResponses?: boolean;
}
