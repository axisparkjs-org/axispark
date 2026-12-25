import { PluginOptions } from '@axisparkjs/core';
import { HttpContext } from '@axisparkjs/http';
import { OpenApiUi } from '../ui/openapi-ui';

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
}
