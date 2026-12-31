import { AxiSparkContext, Plugin } from '@axisparkjs/core';
import { Logger } from '@axisparkjs/logger';
import { OpenApiPluginOptions } from './openapi-plugin-options';
import { OPENAPI_DOCUMENT, OPENAPI_LOGGER, OPENAPI_OPTIONS } from '../di';
import { HttpPlugin } from '@axisparkjs/http';
import { HttpPluginOptions } from '@axisparkjs/http';
import { HTTP_OPTIONS } from '@axisparkjs/http';
import { PluginNotConfiguredError } from '@axisparkjs/core';
import { OpenApiDocumentDefinition } from '../document/openapi-document-definition';
import { OpenApiDocumentGenerator } from '../document/openapi-document-generator';
import { HttpAdapter } from '@axisparkjs/http';
import { HTTP_ADAPTER } from '@axisparkjs/http';
import { RouteDefinition } from '@axisparkjs/http';
import { HttpMethod } from '@axisparkjs/http';
import { Injectable, Injector } from '@axisparkjs/di';
import { ClassType } from '@axisparkjs/common';
import { HttpStatusCode, RouteHandler } from '@axisparkjs/http';
import { OpenApiUiGenerator } from '../ui/openapi-ui-generator';

/**
 * A plugin for integrating OpenAPI documentation into the application.
 */
@Injectable()
export class OpenApiPlugin extends Plugin {
    static override readonly dependencies = [HttpPlugin];

    private context: AxiSparkContext;
    declare protected options: OpenApiPluginOptions;
    private httpOptions: HttpPluginOptions;
    private httpAdapter: HttpAdapter;
    private docsUrls: { jsonUrl: string; yamlUrl: string };
    private uiUrl: string;
    private document: OpenApiDocumentDefinition;

    constructor(
        private logger: Logger,
        private readonly injector: Injector
    ) {
        super();
    }

    async onRegister(context: AxiSparkContext, options?: OpenApiPluginOptions): Promise<void> {
        if (!options) throw new PluginNotConfiguredError(OpenApiPlugin.name);
        this.context = context;
        this.options = options;
        this.logger = this.logger.child('OpenApiPlugin');
        this.httpOptions = await this.injector.get(HTTP_OPTIONS);
        this.httpAdapter = await this.injector.get(HTTP_ADAPTER);

        this.registerContainerBindings();
        if (this.options.enabled === false) {
            await this.logger.info(`Plugin registered, but disabled: the OpenAPI documentation is not served`);
            return;
        }
        this.generateDocsUrl();
        this.configureRoutes();
        await this.generateDocument();

        await this.logger.info(`Plugin registered`);
    }

    private registerContainerBindings(): void {
        this.context.container.bind({ token: OPENAPI_OPTIONS, useValue: this.options });
        this.context.container.bind({ token: OPENAPI_LOGGER, useValue: this.logger });
    }

    private generateDocsUrl(): void {
        let basePath = this.options.globalPrefix ? this.httpOptions.basePath : '';
        let docsUrl = this.options.docsUrl ?? '';
        let yamlDocumentUrl = this.options.yamlDocumentUrl ?? 'openapi.yaml';
        let jsonDocumentUrl = this.options.jsonDocumentUrl ?? 'openapi.json';
        let uiUrl = this.options.uiUrl ?? 'docs';
        uiUrl = uiUrl.startsWith('/') ? uiUrl : `/${uiUrl}`;
        basePath = basePath.startsWith('/') ? basePath : `/${basePath}`;
        docsUrl = docsUrl.startsWith('/') ? docsUrl : `/${docsUrl}`;
        yamlDocumentUrl = yamlDocumentUrl.startsWith('/') ? yamlDocumentUrl : `/${yamlDocumentUrl}`;
        jsonDocumentUrl = jsonDocumentUrl.startsWith('/') ? jsonDocumentUrl : `/${jsonDocumentUrl}`;

        const urls = {
            jsonUrl: `${basePath}${docsUrl}${jsonDocumentUrl}`.replace(/\/+/g, '/').replace(/\/$/, '') || '/',
            yamlUrl: `${basePath}${docsUrl}${yamlDocumentUrl}`.replace(/\/+/g, '/').replace(/\/$/, '') || '/'
        };
        this.uiUrl = `${basePath}${docsUrl}${uiUrl}`.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
        this.docsUrls = urls;
    }

    private configureRoutes(): void {
        const routes: RouteDefinition[] = [];
        if (this.options.exposeJson)
            routes.push(
                new RouteDefinition(
                    { name: 'OpenApiController' } as ClassType,
                    'getOpenApiJson',
                    HttpMethod.Get,
                    this.docsUrls.jsonUrl,
                    ['*'],
                    ['*'],
                    this.secure(async (context) => {
                        context.response.json(this.document.toObject());
                    })
                )
            );

        if (this.options.exposeYaml)
            routes.push(
                new RouteDefinition(
                    { name: 'OpenApiController' } as ClassType,
                    'getOpenApiYaml',
                    HttpMethod.Get,
                    this.docsUrls.yamlUrl,
                    ['*'],
                    ['*'],
                    this.secure(async (context) => {
                        context.response.header('Content-Type', 'text/yaml').send(this.document.toYaml());
                    })
                )
            );

        if (this.options.ui) {
            const html = this.generateUiPage();
            routes.push(
                new RouteDefinition(
                    { name: 'OpenApiController' } as ClassType,
                    'getOpenApiUi',
                    HttpMethod.Get,
                    this.uiUrl,
                    ['*'],
                    ['*'],
                    this.secure(async (context) => {
                        context.response.header('Content-Type', 'text/html; charset=utf-8').send(html);
                    })
                )
            );
        }

        this.httpAdapter.registerRoutes(routes);
    }

    private generateUiPage(): string {
        const documentUrl = this.options.exposeJson ? this.docsUrls.jsonUrl : this.docsUrls.yamlUrl;
        return new OpenApiUiGenerator().generate({
            ui: this.options.ui as Exclude<OpenApiPluginOptions['ui'], false | undefined>,
            title: this.options.info.title,
            documentUrl,
            uiOptions: this.options.uiOptions,
            uiAssetsUrl: this.options.uiAssetsUrl
        });
    }

    private secure(handler: RouteHandler): RouteHandler {
        const secured = this.options.secured;
        if (!secured) return handler;
        return async (context) => {
            if (await secured(context)) return handler(context);
            context.response.status(HttpStatusCode.Unauthorized).json({ message: 'Unauthorized' });
        };
    }

    private async generateDocument(): Promise<void> {
        const openApiDocumentGenerator = await this.injector.get(OpenApiDocumentGenerator);
        const document = openApiDocumentGenerator.generate(this.httpAdapter.getRegisteredRoutes());
        const transform = this.options.transformDocument;
        this.document = transform ? new OpenApiDocumentDefinition(transform(document.toObject() as Record<string, any>)) : document;
        this.context.container.bind({ token: OPENAPI_DOCUMENT, useValue: this.document });
        await this.writeOutputFiles();
    }

    private async writeOutputFiles(): Promise<void> {
        const outputFile = this.options.outputFile;
        if (!outputFile) return;
        const files: [string, 'json' | 'yaml' | undefined][] =
            typeof outputFile === 'string'
                ? [[outputFile, undefined]]
                : [
                      [outputFile.json, 'json'],
                      [outputFile.yaml, 'yaml']
                  ].filter((file): file is [string, 'json' | 'yaml'] => file[0] !== undefined);
        for (const [path, format] of files) {
            await this.document.writeToFile(path, format);
            await this.logger.info(`OpenAPI document written to ${path}`);
        }
    }

    async onStart(): Promise<void> {
        if (this.options.enabled === false) return;
        await this.logger.info(`Plugin started. OpenAPI documentation available`);
        await this.logger.info(`JSON: ${this.options.exposeJson ? this.docsUrls.jsonUrl : 'Not exposed'}`);
        await this.logger.info(`YAML: ${this.options.exposeYaml ? this.docsUrls.yamlUrl : 'Not exposed'}`);
        if (this.options.ui) await this.logger.info(`UI (${this.options.ui}): ${this.uiUrl}`);
    }

    async onStop(): Promise<void> {
        await this.logger.info(`Plugin stopped`);
    }
}
