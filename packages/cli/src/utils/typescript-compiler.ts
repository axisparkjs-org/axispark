import { existsSync } from 'node:fs';
import path from 'node:path';
import execa from 'execa';

/** Runs the TypeScript compiler (`tsc`) installed in a project. */
export class TypeScriptCompiler {
    /**
     * Creates the compiler of a project.
     * @param cwd The folder of the project.
     */
    constructor(private readonly cwd: string) {}

    /** Returns the tsconfig used to build the project: `tsconfig.build.json` or, if it does not exist, `tsconfig.json`. */
    public findTsconfig(): string {
        const tsconfig = ['tsconfig.build.json', 'tsconfig.json'].find((file) => existsSync(path.join(this.cwd, file)));
        if (!tsconfig)
            throw new Error('No tsconfig.build.json or tsconfig.json found. Run the command in the folder of the project, or use the --project option.');
        return tsconfig;
    }

    /** Compiles the project. Throws an error with the output of the compiler when it fails. */
    public async compile(tsconfig: string): Promise<void> {
        await this.run(['-p', tsconfig]);
    }

    /** Reads the `outDir` of a tsconfig, also when it is inherited. Returns `undefined` when the tsconfig does not have one. */
    public async readOutDir(tsconfig: string): Promise<string | undefined> {
        const config = JSON.parse(await this.run(['-p', tsconfig, '--showConfig']));
        const outDir: string | undefined = config.compilerOptions?.outDir;
        return outDir && path.resolve(path.dirname(path.resolve(this.cwd, tsconfig)), outDir);
    }

    private async run(args: string[]): Promise<string> {
        try {
            const { stdout } = await execa('tsc', args, { cwd: this.cwd, stdio: 'pipe', preferLocal: true, localDir: this.cwd });
            return stdout;
        } catch (error) {
            const { code, stdout, stderr, message } = error as execa.ExecaError & { code?: string };
            if (code === 'ENOENT') throw new Error('The TypeScript compiler was not found. Install it with "npm install -D typescript".', { cause: error });
            throw new Error(`The TypeScript compiler failed:\n${stdout || stderr || message}`, { cause: error });
        }
    }
}
