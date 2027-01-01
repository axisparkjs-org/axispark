/** Name of the environment variable that overrides {@link MigrationsOptions.onStart}. The CLI sets it to `none`. */
export const MIGRATIONS_ON_START_ENV = 'AXISPARK_DATA_MIGRATIONS_ON_START';

/** What the `DataPlugin` does with the pending migrations when the application starts. */
export type MigrationsOnStart = 'none' | 'verify' | 'run';

/** Transaction mode of the migrations: one transaction for `all` of them, one for `each`, or `none`. */
export type MigrationsTransactionMode = 'all' | 'each' | 'none';

/** Lock that prevents two instances of the application from running the migrations of a data source at the same time. */
export interface MigrationLockOptions {
    /** Whether the lock is used. Defaults to `true`. */
    enabled?: boolean;
    /** Milliseconds to wait for the lock before failing with `MigrationLockTimeoutError`. Defaults to `60000`. */
    timeout?: number;
    /**
     * MongoDB only: milliseconds the lock lives without being refreshed, so it is released if the process that holds it dies.
     * The holder refreshes it while the migrations run. Defaults to `30000`.
     */
    ttl?: number;
}

/** Migration settings of the `DataPlugin`. */
export interface MigrationsOptions {
    /**
     * What to do with the pending migrations at startup, after the repositories are registered. Defaults to `'none'`.
     *
     * - `'none'`: nothing; run them with the CLI or the `MigrationRunner`.
     * - `'verify'`: fail with `PendingMigrationsError` if there are pending migrations. Recommended in production when the pipeline runs them.
     * - `'run'`: run the pending migrations, inside the lock.
     *
     * The `AXISPARK_DATA_MIGRATIONS_ON_START` environment variable overrides it.
     */
    onStart?: MigrationsOnStart;
    /** Transaction mode. Defaults to `'each'`. A migration can override it with the `transaction` option of `@Migration`, except in `'all'` mode. */
    transaction?: MigrationsTransactionMode;
    /** Lock between instances. */
    lock?: MigrationLockOptions;
}
