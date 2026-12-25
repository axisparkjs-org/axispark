import { Factory } from '@axisparkjs/common';
import { AsyncApiPlugin } from './asyncapi-plugin';
import { AsyncApiPluginOptions } from './asyncapi-plugin-options';

/** Creates the options of the AsyncAPI plugin with their defaults. */
export class AsyncApiPluginOptionsFactoryStatic implements Factory<AsyncApiPluginOptions> {
    /**
     * Creates the options of the AsyncAPI plugin.
     * @param options The options to set: `info` is required.
     * @returns The options, with the defaults of the rest.
     */
    create(options: Omit<AsyncApiPluginOptions, 'plugin'>): AsyncApiPluginOptions {
        return {
            plugin: AsyncApiPlugin,
            docsUrl: '',
            jsonDocumentUrl: 'asyncapi.json',
            yamlDocumentUrl: 'asyncapi.yaml',
            globalPrefix: true,
            exposeJson: true,
            exposeYaml: true,
            ...options
        };
    }
}

/** The factory of the options of the AsyncAPI plugin. */
export const AsyncApiPluginOptionsFactory = new AsyncApiPluginOptionsFactoryStatic();
