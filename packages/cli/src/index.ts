#!/usr/bin/env node

import { Command } from 'commander';
import { buildCommand } from './commands/build';
import { createCommand } from './commands/create';
import { migrationCreateCommand, migrationRevertCommand, migrationRunCommand, migrationStatusCommand } from './commands/migration';
import { openapiCommand } from './commands/openapi';
import { handleCliError } from './errors';

const program = new Command();

program.name('axispark').description('CLI for AxiSpark.js').option('--verbose', 'print the stack trace of the errors');

program.addCommand(createCommand);
program.addCommand(buildCommand);
program.addCommand(openapiCommand);
program.addCommand(migrationCreateCommand);
program.addCommand(migrationRunCommand);
program.addCommand(migrationRevertCommand);
program.addCommand(migrationStatusCommand);
program.parseAsync().catch((error: unknown) => handleCliError(error, Boolean(program.opts().verbose || process.env.DEBUG)));
