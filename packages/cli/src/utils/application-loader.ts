import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

/** The parts of an AxiSpark.js application that the CLI uses. */
export interface LoadedApplication {
    init(): Promise<void>;
    get<T>(token: unknown): Promise<T>;
    destroy(): Promise<void>;
}

/**
 * Loads the application of a project, and the modules it uses, from the project itself, so they are the same instances that the
 * application uses. A `.ts` entry is compiled with the `ts-node` of the project.
 */
export class ApplicationLoader {
    private readonly projectRequire: NodeJS.Require;

    /**
     * Creates the loader of a project.
     * @param cwd The folder of the project.
     */
    constructor(private readonly cwd: string) {
        this.projectRequire = createRequire(path.join(cwd, 'package.json'));
    }

    /**
     * Loads the module that creates the application and returns the application, without initializing it.
     * @param entry The module, relative to the project.
     * @param exportName The name of the export with the application. The default export is used when it does not exist.
     */
    load(entry: string, exportName: string): LoadedApplication {
        const file = path.resolve(this.cwd, entry);
        if (!existsSync(file)) throw new Error(`The entry "${entry}" does not exist.`);
        if (/\.[cm]?ts$/.test(file)) {
            const tsNode = this.require<{ register(options: object): void }>('ts-node', 'Install ts-node in the project, or use the built JavaScript entry.');
            tsNode.register({ transpileOnly: true });
        }

        const module = this.projectRequire(file) as Record<string, unknown>;
        const app = (module[exportName] ?? module.default) as Partial<LoadedApplication> | undefined;
        if (!app || typeof app.init !== 'function' || typeof app.get !== 'function' || typeof app.destroy !== 'function') {
            throw new Error(`"${entry}" does not export an AxiSpark.js application as "${exportName}" or as the default export.`);
        }
        return app as LoadedApplication;
    }

    /**
     * Loads a module from the project.
     * @param module The name of the module.
     * @param hint What to do when the module cannot be loaded.
     */
    require<T>(module: string, hint: string): T {
        try {
            return this.projectRequire(module) as T;
        } catch (error) {
            throw new Error(`Cannot load "${module}" from the project: ${(error as Error).message.split('\n')[0]}. ${hint}`, { cause: error });
        }
    }
}
