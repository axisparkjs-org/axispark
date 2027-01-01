/**
 * Error thrown at startup when the `onStart` migrations policy is `'verify'` and there are migrations that have not run.
 */
export class PendingMigrationsError extends Error {
    /**
     * Creates a new instance of the `PendingMigrationsError` class.
     * @param pending The pending migrations, as `<data source>: <migration>`.
     */
    constructor(public readonly pending: string[]) {
        super(`There are ${pending.length} pending migrations: ${pending.join(', ')}. Run them before starting the application.`);
        this.name = this.constructor.name;
    }
}
