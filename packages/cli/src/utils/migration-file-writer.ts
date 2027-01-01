import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** The options of a new migration file. */
export interface MigrationFileOptions {
    /** The name of the migration. It is converted to kebab case. */
    name: string;
    /** The folder of the file, relative to the project. */
    directory: string;
    /** The data source of the migration, needed when the application has more than one. */
    dataSource?: string;
    /** The timestamp of the migration. Defaults to the current time. */
    timestamp?: number;
}

/** Writes the file of a new migration decorated with `@Migration`, named `<timestamp>-<name>.migration.ts`. */
export class MigrationFileWriter {
    /**
     * Creates the writer of a project.
     * @param cwd The folder of the project.
     */
    constructor(private readonly cwd: string) {}

    /**
     * Writes the migration file.
     * @param options The options of the migration.
     * @returns The absolute path of the written file.
     */
    async write(options: MigrationFileOptions): Promise<string> {
        const name = options.name
            .trim()
            .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
        if (!name) throw new Error(`The migration name "${options.name}" is not valid: use letters and numbers, such as "create-customers".`);

        const timestamp = options.timestamp ?? Date.now();
        const file = path.resolve(this.cwd, options.directory, `${timestamp}-${name}.migration.ts`);

        await mkdir(path.dirname(file), { recursive: true });
        try {
            // The 'wx' flag fails if the file exists, without a separate check that another process could race.
            await writeFile(file, this.render(name, timestamp, options.dataSource), { flag: 'wx' });
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'EEXIST')
                throw new Error(`The file "${path.relative(this.cwd, file)}" already exists.`, { cause: error });
            throw error;
        }
        return file;
    }

    /** Returns the text as a single-quoted TypeScript string literal, with the backslashes, quotes and line breaks escaped. */
    private quote(text: string): string {
        return `'${JSON.stringify(text).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`;
    }

    private render(name: string, timestamp: number, dataSource?: string): string {
        const className = `${name
            .split('-')
            .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
            .join('')}Migration`;
        const safeClassName = /^\d/.test(className) ? `M${className}` : className;
        const options = [`name: '${name}'`, `timestamp: ${timestamp}`, ...(dataSource ? [`dataSource: ${this.quote(dataSource)}`] : [])];

        return `import { DataMigration, Migration } from '@axisparkjs/data';
import { QueryRunner } from 'typeorm';

@Migration({ ${options.join(', ')} })
export class ${safeClassName} implements DataMigration {
    async up(queryRunner: QueryRunner): Promise<void> {
        // await queryRunner.query('...');
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        // await queryRunner.query('...');
    }
}
`;
    }
}
