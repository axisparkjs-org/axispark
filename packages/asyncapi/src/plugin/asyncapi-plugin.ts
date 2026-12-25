import { ClassType } from '@axisparkjs/common';
import { AxiSparkContext, Plugin, PluginNotConfiguredError } from '@axisparkjs/core';
import { Injectable, Injector } from '@axisparkjs/di';
import { HTTP_ADAPTER, HTTP_OPTIONS, HttpAdapter, HttpMethod, HttpPlugin, HttpPluginOptions, RouteDefinition } from '@axisparkjs/http';
import { Logger } from '@axisparkjs/logger';
import { WebSocketPlugin } from '@axisparkjs/websocket';
import { ASYNCAPI_DOCUMENT, ASYNCAPI_LOGGER, ASYNCAPI_OPTIONS } from '../di/tokens';
import { AsyncApiDocumentDefinition } from '../document/asyncapi-document-definition';
import { AsyncApiDocumentGenerator } from '../document/asyncapi-document-generator';
import { AsyncApiPluginOptions } from './asyncapi-plugin-options';

/**
 * A plugin that generates the AsyncAPI 3.0 document of the WebSocket handlers. When the HTTP plugin is registered, it serves the
 * document as JSON and YAML; it can also write it to files.
 */
@Injectable()
export class AsyncApiPlugin extends Plugin {
    static override readonly dependencies = [WebSocketPlugin, { plugin: HttpPlugin, optional: true }];

    private context: AxiSparkContext;
    declare protected options: AsyncApiPluginOptions;
    private document: AsyncApiDocumentDefinition;
    private urls: { json?: string; yaml?: string } = {};

    constructor(
        private logger: Logger,
        private readonly injector: Injector
    ) {
        super();
    }

    async onRegister(context: AxiSparkContext, options?: AsyncApiPluginOptions): Promise<void> {
        if (!options) throw new PluginNotConfiguredError(AsyncApiPlugin.name);
        this.context = context;
        this.options = options;
        this.logger = this.logger.child('AsyncApiPlugin');

        this.context.container.bind({ token: ASYNCAPI_OPTIONS, useValue: this.options });
        this.context.container.bind({ token: ASYNCAPI_LOGGER, useValue: this.logger });

        const generator = await this.injector.get(AsyncApiDocumentGenerator);
        this.document = generator.generate();
        this.context.container.bind({ token: ASYNCAPI_DOCUMENT, useValue: this.document });

        await this.writeOutputFiles();
        await this.registerRoutes();
        await this.logger.info('Plugin registered');
    }

    private async registerRoutes(): Promise<void> {
        if (!this.options.exposeJson && !this.options.exposeYaml) return;
        if (!this.context.plugins.getAll().some((plugin) => plugin.type === HttpPlugin)) {
            await this.logger.warn('The HttpPlugin is not registered: the AsyncAPI document is not served');
            return;
        }

        const httpOptions = await this.injector.get<HttpPluginOptions>(HTTP_OPTIONS);
        const httpAdapter = await this.injector.get<HttpAdapter>(HTTP_ADAPTER);
        const routes: RouteDefinition[] = [];
        const controller = { name: 'AsyncApiController' } as ClassType;

        if (this.options.exposeJson) {
            this.urls.json = this.url(httpOptions, this.options.jsonDocumentUrl ?? 'asyncapi.json');
            routes.push(
                new RouteDefinition(controller, 'getAsyncApiJson', HttpMethod.Get, this.urls.json, ['*'], ['*'], async (context) => {
                    context.response.json(this.document.toObject());
                })
            );
        }
        if (this.options.exposeYaml) {
            this.urls.yaml = this.url(httpOptions, this.options.yamlDocumentUrl ?? 'asyncapi.yaml');
            routes.push(
                new RouteDefinition(controller, 'getAsyncApiYaml', HttpMethod.Get, this.urls.yaml, ['*'], ['*'], async (context) => {
                    context.response.header('Content-Type', 'text/yaml').send(this.document.toYaml());
                })
            );
        }
        httpAdapter.registerRoutes(routes);
    }

    private url(httpOptions: HttpPluginOptions, documentUrl: string): string {
        const basePath = this.options.globalPrefix === false ? '' : (httpOptions.basePath ?? '');
        return `/${basePath}/${this.options.docsUrl ?? ''}/${documentUrl}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1');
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
            await this.logger.info(`AsyncAPI document written to ${path}`);
        }
    }

    async onStart(): Promise<void> {
        await this.logger.info('Plugin started. AsyncAPI documentation available');
        if (this.urls.json) await this.logger.info(`JSON: ${this.urls.json}`);
        if (this.urls.yaml) await this.logger.info(`YAML: ${this.urls.yaml}`);
    }

    async onStop(): Promise<void> {
        await this.logger.info('Plugin stopped');
    }
}
