import { Command, Option } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import path from 'node:path';
import { OpenApiDocumentExporter } from '../utils/openapi-document-exporter';

interface OpenApiCommandOptions {
    entry: string;
    output: string;
    export: string;
    format?: 'json' | 'yaml';
}

export const openapiCommand = new Command('openapi')
    .description('Generate the OpenAPI document of the application without starting the server')
    .option('-e, --entry <file>', 'module that creates the application (a .ts module needs ts-node in the project)', 'src/app.ts')
    .option('-o, --output <file>', 'file to write; .yaml or .yml for YAML, JSON otherwise', 'openapi.json')
    .option('--export <name>', 'name of the export of the module with the application, or the default export', 'app')
    .addOption(new Option('--format <format>', 'format of the file, instead of the one of the extension').choices(['json', 'yaml']))
    .action(async (options: OpenApiCommandOptions) => {
        // Without an animation: the application logs while it initializes, and the output would mix with the spinner.
        const spinner = ora();
        try {
            const output = await new OpenApiDocumentExporter(process.cwd()).export({
                entry: options.entry,
                output: options.output,
                exportName: options.export,
                format: options.format
            });
            spinner.succeed(chalk.green(`OpenAPI document written to ${path.relative(process.cwd(), output) || output}`));
        } catch (error) {
            spinner.fail(chalk.red('OpenAPI document not generated'));
            throw error;
        }
    });
