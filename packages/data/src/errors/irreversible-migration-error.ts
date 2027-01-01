/**
 * Error thrown when a migration without a `down` method is reverted.
 */
export class IrreversibleMigrationError extends Error {
    /**
     * Creates a new instance of the `IrreversibleMigrationError` class.
     * @param migration The name of the migration, as stored in the migrations table.
     */
    constructor(public readonly migration: string) {
        super(`Migration ${migration} cannot be reverted: it does not implement the down method.`);
        this.name = this.constructor.name;
    }
}
