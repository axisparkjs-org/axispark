/**
 * Error thrown when the migrations lock of a data source is not acquired in time, because another instance
 * of the application is running the migrations.
 */
export class MigrationLockTimeoutError extends Error {
    /**
     * Creates a new instance of the `MigrationLockTimeoutError` class.
     * @param dataSource The name of the data source.
     * @param timeout The milliseconds waited for the lock.
     */
    constructor(dataSource: string, timeout: number) {
        super(`The migrations lock of data source '${dataSource}' was not acquired in ${timeout} ms: another instance is running the migrations.`);
        this.name = this.constructor.name;
    }
}
