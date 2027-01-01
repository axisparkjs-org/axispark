import { execFile } from 'node:child_process';
import { cp, mkdtemp, readdir, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { AxiSparkCore, PluginLifecycle } from '@axisparkjs/core';
import { DataPlugin, MigrationLock, MigrationLockTimeoutError, MigrationRunner, PendingMigrationsError, dataSourceToken } from '@axisparkjs/data';
import { createApp } from '@axisparkjs/samples/migrating-databases/src/app';
import { ProductRepository } from '@axisparkjs/samples/migrating-databases/src/repositories/product.repository';
import { DataSource } from 'typeorm';

const execFileAsync = promisify(execFile);

const ROOT = path.resolve(__dirname, '..');
const CLI_PATH = path.join(ROOT, 'packages/cli/lib/index.js');
const SAMPLE = path.join(ROOT, 'samples/migrating-databases');

// Jest sets FORCE_COLOR in its workers, and it changes the format of the output.
const { FORCE_COLOR: _forceColor, ...ENV } = process.env;

const CREATE_PRODUCTS = 'create-products1798761600000';
const INDEX_PRODUCT_NAMES = 'index-product-names1798761600001';

describe('Migrating Databases App', () => {
    let app: AxiSparkCore;
    let runner: MigrationRunner;
    let dataSource: DataSource;

    const names = async () => (await runner.status()).map((migration) => [migration.name, migration.executed]);
    const hasIndex = async () => (await dataSource.query(`SELECT 1 FROM pg_indexes WHERE indexname = 'IDX_migrating_product_name'`)).length === 1;

    beforeAll(async () => {
        app = createApp();
        await app.init();
        runner = await app.get(MigrationRunner);
        dataSource = await app.get<DataSource>(dataSourceToken('PRIMARY'));
        await dataSource.query('DROP TABLE IF EXISTS "migrating_product"');
        await dataSource.query('DROP TABLE IF EXISTS "migrating_databases_migrations"');
    }, 30_000);

    afterAll(async () => {
        await app?.destroy();
    });

    it('lists the decorated migrations as pending', async () => {
        expect(await names()).toEqual([
            [CREATE_PRODUCTS, false],
            [INDEX_PRODUCT_NAMES, false]
        ]);
    });

    it("fails at startup with the pending migrations when onStart is 'verify'", async () => {
        const verifying = createApp({ onStart: 'verify' });
        try {
            await verifying.init();

            // A plugin that fails to register is left in the Error state, and the plugins that depend on it do not start.
            const plugin = await verifying.get(DataPlugin);
            expect(plugin.getState()).toBe(PluginLifecycle.Error);
            expect(plugin.getStateError()).toBeInstanceOf(PendingMigrationsError);
            expect(plugin.getStateError()?.message).toContain(`PRIMARY: ${CREATE_PRODUCTS}, PRIMARY: ${INDEX_PRODUCT_NAMES}`);
        } finally {
            await verifying.destroy();
        }
    }, 30_000);

    it("runs the migrations at startup when onStart is 'run', with injected repositories in their transaction", async () => {
        const running = createApp({ onStart: 'run' });
        try {
            await running.init();
        } finally {
            await running.destroy();
        }

        expect(await names()).toEqual([
            [CREATE_PRODUCTS, true],
            [INDEX_PRODUCT_NAMES, true]
        ]);
        const products = await app.get(ProductRepository);
        expect((await products.find({ order: { name: 'ASC' } })).map((product) => product.name)).toEqual(['Keyboard', 'Mouse', 'Screen']);
        expect(await hasIndex()).toBe(true);
        await expect(runner.run()).resolves.toEqual([]);
    }, 30_000);

    it('does not run the migrations while another instance holds the lock', async () => {
        await runner.revert('PRIMARY');
        const lock = await app.get(MigrationLock);

        await lock.run('PRIMARY', dataSource, {}, async () => {
            await expect(runner.run()).rejects.toBeInstanceOf(MigrationLockTimeoutError);
        });

        await expect(runner.run()).resolves.toEqual([{ dataSource: 'PRIMARY', name: INDEX_PRODUCT_NAMES, timestamp: 1798761600001, executed: true }]);
    }, 30_000);

    it('reverts the migrations, the newest first', async () => {
        const reverted = await runner.revert(undefined, 5);

        expect(reverted.map((migration) => migration.name)).toEqual([INDEX_PRODUCT_NAMES, CREATE_PRODUCTS]);
        expect(await dataSource.query(`SELECT to_regclass('migrating_product') AS "table"`)).toEqual([{ table: null }]);
        expect(await names()).toEqual([
            [CREATE_PRODUCTS, false],
            [INDEX_PRODUCT_NAMES, false]
        ]);
    }, 30_000);

    describe('CLI', () => {
        let project: string;

        const cli = (...args: string[]) => execFileAsync(process.execPath, [CLI_PATH, ...args], { cwd: project, env: ENV });

        beforeAll(async () => {
            // The sample is copied with the packages of the repository, so it runs their compiled code as an installed application.
            project = await mkdtemp(path.join(os.tmpdir(), 'axispark-migrations-e2e-'));
            await cp(path.join(SAMPLE, 'src'), path.join(project, 'src'), { recursive: true });
            await cp(path.join(SAMPLE, 'tsconfig.json'), path.join(project, 'tsconfig.json'));
            await symlink(path.join(ROOT, 'node_modules'), path.join(project, 'node_modules'), 'junction');
        });

        afterAll(async () => {
            await rm(project, { recursive: true, force: true });
        });

        it('shows the status, runs and reverts the migrations', async () => {
            expect((await cli('migration:status')).stdout).toContain(`[ ] PRIMARY: ${CREATE_PRODUCTS}`);

            const run = await cli('migration:run', '--entry', 'src/app.ts');
            expect(run.stderr).toContain('2 migrations executed');
            expect(run.stdout).toContain(`PRIMARY: ${INDEX_PRODUCT_NAMES}`);
            expect((await cli('migration:status', '-d', 'PRIMARY')).stdout).toContain('All migrations executed');
            expect(await hasIndex()).toBe(true);

            const revert = await cli('migration:revert', '--steps', '2');
            expect(revert.stderr).toContain('2 migrations reverted');
            expect(await names()).toEqual([
                [CREATE_PRODUCTS, false],
                [INDEX_PRODUCT_NAMES, false]
            ]);
        }, 120_000);

        it('creates a migration file', async () => {
            const { stdout } = await cli('migration:create', 'add-prices');

            expect(stdout).toMatch(/Migration written to src\/migrations\/\d{13}-add-prices\.migration\.ts/);
            expect((await readdir(path.join(project, 'src/migrations'))).some((file) => file.endsWith('-add-prices.migration.ts'))).toBe(true);
        }, 60_000);
    });
});
