import path from 'node:path';
import { ApplicationLoader } from './application-loader';

/** The options of an export of the OpenAPI document. */
export interface OpenApiExportOptions {
    /** The module that creates the application, relative to the project. A `.ts` module is compiled with the `ts-node` of the project. */
    entry: string;
    /** The file to write, relative to the project. */
    output: string;
    /** The name of the export of the module with the application. Defaults to `app`, then the default export. */
    exportName?: string;
    /** The format of the file: `json` or `yaml`. By default, it depends on the extension of `output`. */
    format?: 'json' | 'yaml';
}

/** The parts of the OpenAPI document that the exporter uses. */
interface ExportedDocument {
    writeToFile(path: string, format?: 'json' | 'yaml'): Promise<void>;
}

/**
 * Generates the OpenAPI document of an application without starting it: it loads the module that creates the application, initializes
 * it, which registers the plugins and their routes without listening on a port, writes the document of the OpenAPI plugin and destroys
 * the application. The modules are loaded from the project, so they are the same instances that the application uses.
 */
export class OpenApiDocumentExporter {
    private readonly loader: ApplicationLoader;

    /**
     * Creates the exporter of a project.
     * @param cwd The folder of the project.
     */
    constructor(private readonly cwd: string) {
        this.loader = new ApplicationLoader(cwd);
    }

    /**
     * Writes the OpenAPI document of the application.
     * @param options The options of the export.
     * @returns The absolute path of the written file.
     */
    public async export(options: OpenApiExportOptions): Promise<string> {
        const openapi = this.loader.require<{ OPENAPI_DOCUMENT?: unknown }>('@axisparkjs/openapi', 'Install @axisparkjs/openapi in the project.');
        const app = this.loader.load(options.entry, options.exportName ?? 'app');
        const output = path.resolve(this.cwd, options.output);

        await app.init();
        try {
            const document = await app.get<ExportedDocument | undefined>(openapi.OPENAPI_DOCUMENT).catch(() => undefined);
            if (!document) throw new Error('The application does not generate an OpenAPI document: use the OpenApiPlugin, and check that it is enabled.');
            await document.writeToFile(output, options.format);
        } finally {
            await app.destroy();
        }
        return output;
    }
}
