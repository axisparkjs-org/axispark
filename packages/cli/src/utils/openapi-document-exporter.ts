import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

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

/** The parts of an AxiSpark.js application that the exporter uses. */
interface ExportedApplication {
    init(): Promise<void>;
    get<T>(token: unknown): Promise<T>;
    destroy(): Promise<void>;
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
    private readonly projectRequire: NodeJS.Require;

    /**
     * Creates the exporter of a project.
     * @param cwd The folder of the project.
     */
    constructor(private readonly cwd: string) {
        this.projectRequire = createRequire(path.join(cwd, 'package.json'));
    }

    /**
     * Writes the OpenAPI document of the application.
     * @param options The options of the export.
     * @returns The absolute path of the written file.
     */
    public async export(options: OpenApiExportOptions): Promise<string> {
        const entry = path.resolve(this.cwd, options.entry);
        if (!existsSync(entry)) throw new Error(`The entry "${options.entry}" does not exist.`);
        if (/\.[cm]?ts$/.test(entry)) this.registerTypeScript();

        const openapi = this.load<{ OPENAPI_DOCUMENT?: unknown }>('@axisparkjs/openapi', 'Install @axisparkjs/openapi in the project.');
        const app = this.findApplication(this.projectRequire(entry), options.exportName ?? 'app', options.entry);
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

    private registerTypeScript(): void {
        const tsNode = this.load<{ register(options: object): void }>('ts-node', 'Install ts-node in the project, or use the built JavaScript entry.');
        tsNode.register({ transpileOnly: true });
    }

    private findApplication(module: Record<string, unknown>, exportName: string, entry: string): ExportedApplication {
        const app = (module[exportName] ?? module.default) as Partial<ExportedApplication> | undefined;
        if (!app || typeof app.init !== 'function' || typeof app.get !== 'function' || typeof app.destroy !== 'function') {
            throw new Error(`"${entry}" does not export an AxiSpark.js application as "${exportName}" or as the default export.`);
        }
        return app as ExportedApplication;
    }

    private load<T>(module: string, hint: string): T {
        try {
            return this.projectRequire(module) as T;
        } catch (error) {
            throw new Error(`Cannot load "${module}" from the project: ${(error as Error).message.split('\n')[0]}. ${hint}`, { cause: error });
        }
    }
}
