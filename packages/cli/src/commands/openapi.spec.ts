import path from 'node:path';
import ora from 'ora';

jest.mock('ora', () => ({
    __esModule: true,
    default: jest.fn()
}));

const exporter = { export: jest.fn() };
const ExporterMock = jest.fn();

jest.mock('../utils/openapi-document-exporter', () => ({ OpenApiDocumentExporter: ExporterMock }));

describe('openapi command', () => {
    const cwd = process.cwd();
    let spinner: { succeed: jest.Mock; fail: jest.Mock };

    /** Commander keeps the options of the previous execution, so each test loads the command again. */
    const run = async (...args: string[]) => {
        let command!: typeof import('./openapi').openapiCommand;
        await jest.isolateModulesAsync(async () => {
            command = (await import('./openapi')).openapiCommand;
        });
        await command.parseAsync(args, { from: 'user' });
    };

    beforeEach(() => {
        jest.resetAllMocks();
        spinner = { succeed: jest.fn(), fail: jest.fn() };
        jest.mocked(ora).mockReturnValue(spinner as any);
        ExporterMock.mockImplementation(() => exporter);
        exporter.export.mockImplementation(async (options) => path.resolve(cwd, options.output));
    });

    it('exports the document of src/app.ts to openapi.json by default', async () => {
        await run();

        expect(ExporterMock).toHaveBeenCalledWith(cwd);
        expect(exporter.export).toHaveBeenCalledWith({ entry: 'src/app.ts', output: 'openapi.json', exportName: 'app', format: undefined });
        expect(spinner.succeed).toHaveBeenCalledWith(expect.stringContaining('OpenAPI document written to openapi.json'));
    });

    it('uses the --entry, --output, --export and --format options', async () => {
        await run('-e', 'dist/app.js', '-o', 'docs/api.txt', '--export', 'server', '--format', 'yaml');

        expect(exporter.export).toHaveBeenCalledWith({ entry: 'dist/app.js', output: 'docs/api.txt', exportName: 'server', format: 'yaml' });
        expect(spinner.succeed).toHaveBeenCalledWith(expect.stringContaining(path.join('docs', 'api.txt')));
    });

    it('prints the absolute path when the output is the folder of the project', async () => {
        exporter.export.mockResolvedValue(cwd);

        await run();

        expect(spinner.succeed).toHaveBeenCalledWith(expect.stringContaining(cwd));
    });

    it('fails and rethrows the error of the export', async () => {
        const error = new Error('No app');
        exporter.export.mockRejectedValue(error);

        await expect(run()).rejects.toThrow(error);
        expect(spinner.fail).toHaveBeenCalledWith(expect.stringContaining('OpenAPI document not generated'));
    });
});
