/**
 * Error thrown when a migration is declared with invalid options, such as a timestamp that does not have 13 digits.
 */
export class InvalidMigrationError extends Error {
    /**
     * Creates a new instance of the `InvalidMigrationError` class.
     * @param target The name of the migration class.
     * @param reason Why the migration is not valid.
     */
    constructor(target: string, reason: string) {
        super(`Migration ${target} is not valid: ${reason}`);
        this.name = this.constructor.name;
    }
}
