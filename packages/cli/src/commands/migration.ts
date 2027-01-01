import { Command, InvalidArgumentError } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import path from 'node:path';
import { MigrationCommandRunner, MigrationStatusEntry } from '../utils/migration-command-runner';
import { MigrationFileWriter } from '../utils/migration-file-writer';

interface ApplicationCommandOptions {
    entry: string;
    export: string;
    dataSource?: string;
}

/** Adds the options that select the application and the data source. */
const applicationOptions = (command: Command) =>
    command
        .option('-e, --entry <file>', 'module that creates the application (a .ts module needs ts-node in the project)', 'src/app.ts')
        .option('--export <name>', 'name of the export of the module with the application, or the default export', 'app')
        .option('-d, --data-source <name>', 'name of the data source, instead of all of them');

const execute = <T>(options: ApplicationCommandOptions, action: Parameters<MigrationCommandRunner['execute']>[1]) =>
    new MigrationCommandRunner(process.cwd()).execute({ entry: options.entry, exportName: options.export }, action) as Promise<T>;

const describe = (migration: MigrationStatusEntry) => `${migration.dataSource}: ${migration.name}`;

export const migrationCreateCommand = new Command('migration:create')
    .description('Create a migration file decorated with @Migration')
    .argument('<name>', 'name of the migration, such as create-customers')
    .option('--dir <folder>', 'folder of the migration', 'src/migrations')
    .option('-d, --data-source <name>', 'data source of the migration, needed when the application has more than one')
    .action(async (name: string, options: { dir: string; dataSource?: string }) => {
        const file = await new MigrationFileWriter(process.cwd()).write({ name, directory: options.dir, dataSource: options.dataSource });
        console.log(chalk.green(`✓ Migration written to ${path.relative(process.cwd(), file)}`));
    });

export const migrationRunCommand = applicationOptions(new Command('migration:run'))
    .description('Run the pending migrations of the application')
    .action(async (options: ApplicationCommandOptions) => {
        // Without an animation: the application logs while it initializes, and the output would mix with the spinner.
        const spinner = ora();
        try {
            const executed = await execute<MigrationStatusEntry[]>(options, (runner) => runner.run(options.dataSource));
            spinner.succeed(chalk.green(executed.length > 0 ? `${executed.length} migrations executed` : 'No pending migrations'));
            executed.forEach((migration) => console.log(`  ${describe(migration)}`));
        } catch (error) {
            spinner.fail(chalk.red('Migrations not executed'));
            throw error;
        }
    });

export const migrationRevertCommand = applicationOptions(new Command('migration:revert'))
    .description('Revert the last executed migrations of a data source')
    .option(
        '-s, --steps <number>',
        'number of migrations to revert',
        (value) => {
            const steps = Number(value);
            if (!Number.isInteger(steps) || steps < 1) throw new InvalidArgumentError('Use a positive integer.');
            return steps;
        },
        1
    )
    .action(async (options: ApplicationCommandOptions & { steps: number }) => {
        const spinner = ora();
        try {
            const reverted = await execute<MigrationStatusEntry[]>(options, (runner) => runner.revert(options.dataSource, options.steps));
            spinner.succeed(chalk.green(reverted.length > 0 ? `${reverted.length} migrations reverted` : 'No executed migrations to revert'));
            reverted.forEach((migration) => console.log(`  ${describe(migration)}`));
        } catch (error) {
            spinner.fail(chalk.red('Migrations not reverted'));
            throw error;
        }
    });

export const migrationStatusCommand = applicationOptions(new Command('migration:status'))
    .description('List the migrations of the application and whether they have been executed')
    .action(async (options: ApplicationCommandOptions) => {
        const migrations = await execute<MigrationStatusEntry[]>(options, (runner) => runner.status(options.dataSource));
        if (migrations.length === 0) {
            console.log(chalk.yellow('No migrations found'));
            return;
        }
        for (const migration of migrations) {
            console.log(migration.executed ? chalk.green(`[X] ${describe(migration)}`) : chalk.yellow(`[ ] ${describe(migration)}`));
        }
        const pending = migrations.filter((migration) => !migration.executed).length;
        console.log(pending > 0 ? chalk.yellow(`${pending} pending migrations`) : chalk.green('All migrations executed'));
    });
