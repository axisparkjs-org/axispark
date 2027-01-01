import { ApplicationLoader } from './application-loader';

/** A migration and whether it has been executed, as the `MigrationRunner` of `@axisparkjs/data` returns it. */
export interface MigrationStatusEntry {
    dataSource: string;
    name: string;
    timestamp: number;
    executed: boolean;
}

/** The parts of the `MigrationRunner` of `@axisparkjs/data` that the CLI uses. */
export interface ProjectMigrationRunner {
    run(dataSource?: string): Promise<MigrationStatusEntry[]>;
    revert(dataSource?: string, steps?: number): Promise<MigrationStatusEntry[]>;
    status(dataSource?: string): Promise<MigrationStatusEntry[]>;
}

/** The module that creates the application. */
export interface ApplicationEntryOptions {
    /** The module, relative to the project. A `.ts` module is compiled with the `ts-node` of the project. */
    entry: string;
    /** The name of the export with the application. Defaults to `app`, then the default export. */
    exportName?: string;
}

/**
 * Runs an action with the `MigrationRunner` of an application, without starting it: it loads the module that creates the application,
 * initializes it with the `onStart` migrations policy forced to `none`, so the initialization does not migrate, runs the action and
 * destroys the application.
 */
export class MigrationCommandRunner {
    /** The environment variable that overrides the `onStart` migrations policy of the `DataPlugin`. */
    static readonly ON_START_ENV = 'AXISPARK_DATA_MIGRATIONS_ON_START';

    private readonly loader: ApplicationLoader;

    /**
     * Creates the runner of a project.
     * @param cwd The folder of the project.
     */
    constructor(cwd: string) {
        this.loader = new ApplicationLoader(cwd);
    }

    /**
     * Initializes the application, runs the action with its `MigrationRunner` and destroys the application.
     * @param options The module that creates the application.
     * @param action The action to run.
     * @returns What the action returns.
     */
    async execute<T>(options: ApplicationEntryOptions, action: (runner: ProjectMigrationRunner) => Promise<T>): Promise<T> {
        const data = this.loader.require<{ MigrationRunner?: unknown }>('@axisparkjs/data', 'Install @axisparkjs/data in the project.');
        const app = this.loader.load(options.entry, options.exportName ?? 'app');

        const previous = process.env[MigrationCommandRunner.ON_START_ENV];
        process.env[MigrationCommandRunner.ON_START_ENV] = 'none';
        try {
            await app.init();
            try {
                const runner = await app.get<ProjectMigrationRunner | undefined>(data.MigrationRunner).catch(() => undefined);
                if (!runner) throw new Error('The application does not have migrations: use the DataPlugin of @axisparkjs/data.');
                return await action(runner);
            } finally {
                await app.destroy();
            }
        } finally {
            if (previous === undefined) delete process.env[MigrationCommandRunner.ON_START_ENV];
            else process.env[MigrationCommandRunner.ON_START_ENV] = previous;
        }
    }
}
