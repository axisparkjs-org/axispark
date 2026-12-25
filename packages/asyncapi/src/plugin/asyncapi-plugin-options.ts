import { PluginOptions } from '@axisparkjs/core';
import { AsyncApiInfo, AsyncApiServer } from '../types/asyncapi-info';

/** The options of the AsyncAPI plugin. */
export interface AsyncApiPluginOptions extends PluginOptions {
    /** The title, version and description of the application. */
    info: AsyncApiInfo;
    /** The servers where the application accepts connections, by name: `{ production: { host: 'api.example.com', protocol: 'wss', pathname: '/ws' } }`. */
    servers?: Record<string, AsyncApiServer>;
    /** The content type of the messages. Defaults to `application/json`. */
    defaultContentType?: string;
    /** The path of the documents, after the `basePath` of the HTTP plugin when `globalPrefix` is true. Defaults to `''`. */
    docsUrl?: string;
    /** The path of the JSON document. Defaults to `asyncapi.json`. */
    jsonDocumentUrl?: string;
    /** The path of the YAML document. Defaults to `asyncapi.yaml`. */
    yamlDocumentUrl?: string;
    /** Whether the documents are served under the `basePath` of the HTTP plugin. Defaults to `true`. */
    globalPrefix?: boolean;
    /** Whether the JSON document is served by the HTTP plugin, when it is registered. Defaults to `true`. */
    exposeJson?: boolean;
    /** Whether the YAML document is served by the HTTP plugin, when it is registered. Defaults to `true`. */
    exposeYaml?: boolean;
    /**
     * Writes the document to files when the plugin is registered: a path (`.yaml` or `.yml` for YAML, JSON otherwise) or one path per
     * format. The paths are relative to the current working directory.
     */
    outputFile?: string | { json?: string; yaml?: string };
}
