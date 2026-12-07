import { Command } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { TypeScriptCompiler } from '../utils/typescript-compiler';

interface BuildOptions {
    project?: string;
    outDir?: string;
    manifest: boolean;
}

export const buildCommand = new Command('build')
    .description('Compile the project and generate its module manifest')
    .option('-p, --project <tsconfig>', 'tsconfig used to compile (default: tsconfig.build.json, then tsconfig.json)')
    .option('--out-dir <dir>', 'output folder where the manifest is written, i.e. the basePath of the built app (default: outDir of the tsconfig)')
    .option('--no-manifest', 'compile only, without generating the manifest')
    .action(async (options: BuildOptions) => {
        const spinner = ora('Building project...').start();
        try {
            const cwd = process.cwd();
            const compiler = new TypeScriptCompiler(cwd);
            const tsconfig = options.project ?? compiler.findTsconfig();

            // 1. Compile the project
            await compiler.compile(tsconfig);

            // 2. Find the output folder
            const outDir = options.outDir ? path.resolve(cwd, options.outDir) : await compiler.readOutDir(tsconfig);

            // Loaded on demand, so the other commands do not load the core package.
            const { ManifestWriter } = await import('../utils/manifest-writer');

            if (!options.manifest) {
                if (outDir) await new ManifestWriter(outDir).remove();
                spinner.succeed(chalk.green('Build done'));
                return;
            }

            if (!outDir) throw new Error(`"${tsconfig}" does not have an "outDir". Add it, or use the --out-dir option.`);
            if (!existsSync(outDir)) throw new Error(`The output folder "${outDir}" does not exist.`);

            // 3. Generate the manifest
            const modules = await new ManifestWriter(outDir).write();
            spinner.succeed(chalk.green(`Build done — ${modules} modules in the manifest`));
        } catch (error) {
            spinner.fail(chalk.red('Build failed'));
            throw error;
        }
    });
