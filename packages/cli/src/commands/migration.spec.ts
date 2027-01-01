import ora from 'ora';

jest.mock('ora', () => ({
    __esModule: true,
    default: jest.fn()
}));

const runner = { run: jest.fn(), revert: jest.fn(), status: jest.fn() };
const commandRunner = { execute: jest.fn() };
const CommandRunnerMock = jest.fn();
const writer = { write: jest.fn() };
const WriterMock = jest.fn();

jest.mock('../utils/migration-command-runner', () => ({ MigrationCommandRunner: CommandRunnerMock }));
jest.mock('../utils/migration-file-writer', () => ({ MigrationFileWriter: WriterMock }));

describe('migration commands', () => {
    const cwd = process.cwd();
    let spinner: { succeed: jest.Mock; fail: jest.Mock };
    let log: jest.SpyInstance;

    /** Commander keeps the options of the previous execution, so each test loads the commands again. */
    const run = async (command: string, ...args: string[]) => {
        let commands!: typeof import('./migration');
        await jest.isolateModulesAsync(async () => {
            commands = await import('./migration');
        });
        const byName = {
            'migration:create': commands.migrationCreateCommand,
            'migration:run': commands.migrationRunCommand,
            'migration:revert': commands.migrationRevertCommand,
            'migration:status': commands.migrationStatusCommand
        } as const;
        await byName[command as keyof typeof byName].exitOverride().parseAsync(args, { from: 'user' });
    };
    const output = () => log.mock.calls.map(([line]) => line).join('\n');
    const migration = (name: string, executed: boolean) => ({ dataSource: 'PRIMARY', name, timestamp: 1798761600000, executed });

    beforeEach(() => {
        jest.resetAllMocks();
        log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
        spinner = { succeed: jest.fn(), fail: jest.fn() };
        jest.mocked(ora).mockReturnValue(spinner as any);
        CommandRunnerMock.mockImplementation(() => commandRunner);
        commandRunner.execute.mockImplementation(async (_options, action) => action(runner));
        WriterMock.mockImplementation(() => writer);
    });

    afterEach(() => {
        log.mockRestore();
    });

    it('creates a migration file', async () => {
        writer.write.mockResolvedValue(`${cwd}/src/migrations/1798761600000-create-customers.migration.ts`);

        await run('migration:create', 'create-customers', '-d', 'PRIMARY');

        expect(WriterMock).toHaveBeenCalledWith(cwd);
        expect(writer.write).toHaveBeenCalledWith({ name: 'create-customers', directory: 'src/migrations', dataSource: 'PRIMARY' });
        expect(output()).toContain('Migration written to src/migrations/1798761600000-create-customers.migration.ts');
    });

    it('runs the pending migrations of src/app.ts by default', async () => {
        runner.run.mockResolvedValueOnce([migration('a1798761600000', true)]).mockResolvedValueOnce([]);

        await run('migration:run');
        await run('migration:run', '-e', 'dist/app.js', '--export', 'server', '-d', 'PRIMARY');

        expect(CommandRunnerMock).toHaveBeenCalledWith(cwd);
        expect(commandRunner.execute).toHaveBeenNthCalledWith(1, { entry: 'src/app.ts', exportName: 'app' }, expect.any(Function));
        expect(commandRunner.execute).toHaveBeenNthCalledWith(2, { entry: 'dist/app.js', exportName: 'server' }, expect.any(Function));
        expect(runner.run).toHaveBeenNthCalledWith(1, undefined);
        expect(runner.run).toHaveBeenNthCalledWith(2, 'PRIMARY');
        expect(spinner.succeed).toHaveBeenCalledWith(expect.stringContaining('1 migrations executed'));
        expect(spinner.succeed).toHaveBeenCalledWith(expect.stringContaining('No pending migrations'));
        expect(output()).toContain('PRIMARY: a1798761600000');
    });

    it('fails and rethrows the error of the run', async () => {
        const error = new Error('lock timeout');
        runner.run.mockRejectedValue(error);

        await expect(run('migration:run')).rejects.toThrow(error);
        expect(spinner.fail).toHaveBeenCalledWith(expect.stringContaining('Migrations not executed'));
    });

    it('reverts the given number of migrations', async () => {
        runner.revert.mockResolvedValueOnce([migration('b1798761600001', false), migration('a1798761600000', false)]).mockResolvedValueOnce([]);

        await run('migration:revert', '--steps', '2', '-d', 'PRIMARY');
        await run('migration:revert');

        expect(runner.revert).toHaveBeenNthCalledWith(1, 'PRIMARY', 2);
        expect(runner.revert).toHaveBeenNthCalledWith(2, undefined, 1);
        expect(spinner.succeed).toHaveBeenCalledWith(expect.stringContaining('2 migrations reverted'));
        expect(spinner.succeed).toHaveBeenCalledWith(expect.stringContaining('No executed migrations to revert'));
    });

    it('rejects an invalid number of steps, and rethrows the error of the revert', async () => {
        await expect(run('migration:revert', '--steps', '0')).rejects.toThrow('Use a positive integer.');

        const error = new Error('irreversible');
        runner.revert.mockRejectedValue(error);
        await expect(run('migration:revert')).rejects.toThrow(error);
        expect(spinner.fail).toHaveBeenCalledWith(expect.stringContaining('Migrations not reverted'));
    });

    it('prints the status of the migrations', async () => {
        runner.status
            .mockResolvedValueOnce([migration('a1798761600000', true), migration('b1798761600001', false)])
            .mockResolvedValueOnce([migration('a1798761600000', true)])
            .mockResolvedValueOnce([]);

        await run('migration:status', '-d', 'PRIMARY');
        expect(runner.status).toHaveBeenCalledWith('PRIMARY');
        expect(output()).toContain('[X] PRIMARY: a1798761600000');
        expect(output()).toContain('[ ] PRIMARY: b1798761600001');
        expect(output()).toContain('1 pending migrations');

        await run('migration:status');
        expect(output()).toContain('All migrations executed');

        await run('migration:status');
        expect(output()).toContain('No migrations found');
    });
});
