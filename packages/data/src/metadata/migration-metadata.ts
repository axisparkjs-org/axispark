import { MetadataFromClass } from '@axisparkjs/common';

/** Metadata recorded by {@link Migration} on a migration class. */
export interface MigrationMetadata extends MetadataFromClass {
    /**
     * Stable identifier of the migration. The class name is not used because a minifier can change it,
     * and the migration would run again.
     */
    name: string;
    /** Timestamp of 13 digits (milliseconds since the epoch) that sets the order of the migration. */
    timestamp: number;
    /** Name of the data source the migration belongs to. Required only when more than one data source is configured. */
    dataSource?: string;
    /**
     * Whether the migration runs inside a transaction, overriding the `transaction` mode of the plugin options.
     * Set it to `false` for statements that cannot run in a transaction, such as `CREATE INDEX CONCURRENTLY`.
     */
    transaction?: boolean;
}
