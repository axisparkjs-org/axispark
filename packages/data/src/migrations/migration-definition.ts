import { ClassType } from '@axisparkjs/common';
import { MigrationAdapter } from './migration-adapter';

/** Runtime description of a class decorated with `@Migration`. */
export class MigrationDefinition {
    constructor(
        /** The decorated migration class. */
        public readonly target: ClassType,
        /** The name stored in the migrations table: the name of the migration followed by its timestamp. */
        public readonly id: string,
        /** The timestamp of the migration. */
        public readonly timestamp: number,
        /** The name of the data source the migration belongs to. */
        public readonly dataSourceName: string,
        /** The migration instance, adapted to the `MigrationInterface` of TypeORM. */
        public readonly instance: MigrationAdapter
    ) {}
}
