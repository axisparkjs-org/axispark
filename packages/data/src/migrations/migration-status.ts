/** A migration of a data source and whether it has been executed. */
export interface MigrationStatus {
    /** The name of the data source. */
    dataSource: string;
    /** The name stored in the migrations table: the name of the migration followed by its timestamp. */
    name: string;
    /** The timestamp of the migration. */
    timestamp: number;
    /** Whether the migration is recorded as executed in the migrations table. */
    executed: boolean;
}
