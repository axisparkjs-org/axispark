import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MigrationFileWriter } from './migration-file-writer';

describe('MigrationFileWriter', () => {
    let project: string;

    beforeEach(async () => {
        project = await mkdtemp(path.join(os.tmpdir(), 'axispark-migration-writer-'));
    });

    afterEach(async () => {
        await rm(project, { recursive: true, force: true });
    });

    it('writes a migration decorated with @Migration', async () => {
        const file = await new MigrationFileWriter(project).write({ name: 'CreateCustomers', directory: 'src/migrations', timestamp: 1798761600000 });

        expect(file).toBe(path.join(project, 'src/migrations/1798761600000-create-customers.migration.ts'));
        const content = await readFile(file, 'utf8');
        expect(content).toContain("import { DataMigration, Migration } from '@axisparkjs/data';");
        expect(content).toContain("@Migration({ name: 'create-customers', timestamp: 1798761600000 })");
        expect(content).toContain('export class CreateCustomersMigration implements DataMigration {');
        expect(content).toContain('async down(queryRunner: QueryRunner): Promise<void> {');
    });

    it('adds the data source and names classes that would start with a digit', async () => {
        const file = await new MigrationFileWriter(project).write({ name: ' 2fa codes!', directory: 'db', dataSource: 'PRIMARY' });

        expect(path.basename(file)).toMatch(/^\d{13}-2fa-codes\.migration\.ts$/);
        const content = await readFile(file, 'utf8');
        expect(content).toMatch(/@Migration\(\{ name: '2fa-codes', timestamp: \d{13}, dataSource: 'PRIMARY' \}\)/);
        expect(content).toContain('export class M2faCodesMigration implements DataMigration {');
    });

    it('escapes the data source as a TypeScript string', async () => {
        const file = await new MigrationFileWriter(project).write({ name: 'a', directory: 'm', dataSource: `it's\\"\n`, timestamp: 1798761600000 });

        expect(await readFile(file, 'utf8')).toContain(`dataSource: 'it\\'s\\\\"\\n' })`);
    });

    it('rethrows the errors of the file system', async () => {
        await writeFile(path.join(project, 'm'), '');

        await expect(new MigrationFileWriter(project).write({ name: 'a', directory: 'm/sub' })).rejects.toThrow(/EEXIST|ENOTDIR/);
    });

    it('rejects an invalid name and an existing file', async () => {
        const writer = new MigrationFileWriter(project);
        await writer.write({ name: 'a', directory: 'm', timestamp: 1798761600000 });

        await expect(writer.write({ name: '--', directory: 'm' })).rejects.toThrow('The migration name "--" is not valid');
        await expect(writer.write({ name: 'a', directory: 'm', timestamp: 1798761600000 })).rejects.toThrow(
            `The file "${path.join('m', '1798761600000-a.migration.ts')}" already exists.`
        );
    });
});
