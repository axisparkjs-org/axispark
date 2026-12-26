# `@axisparkjs/cli`

Command-line interface to scaffold new AxiSpark.js projects from ready-to-run TypeScript templates, and to build them.

The complete guide is in the [CLI documentation](https://axisparkjs.com/docs/getting-started/cli).

## What the package does

- Provides the `axispark create` command to generate a new project in a new directory.
- Downloads one of the official templates: `default`, `http`, `http-security`, `scheduler` or `http-openapi`.
- Aligns every `@axisparkjs/*` dependency of the generated project with the CLI version.
- Optionally installs the project dependencies with npm.
- Provides the `axispark build` command to compile a project and generate its module manifest, which makes the application start faster.
- Provides the `axispark openapi` command to write the OpenAPI document of an application without starting its server.

## Install and use

```bash
npm install -g @axisparkjs/cli
```

Create a project interactively, or pass every option to skip the questions:

```bash
axispark create my-app --template http --install
cd my-app
npm run dev
```

| Argument / Option | Description |
| --- | --- |
| `[name]` | Project name and directory to create. Asked if omitted. |
| `-t, --template <template>` | Template to use. A list is shown if omitted. |
| `-i, --install` / `--no-install` | Install, or skip installing, the dependencies. Asked if omitted. |

## Build a project

`axispark build` compiles the project with its own `tsc` and writes `axispark.manifest.json` in the output folder. The built application loads its modules from that list, without walking the file system. The projects created with the CLI run it with `npm run build`.

```bash
npm install -D @axisparkjs/cli
npx axispark build
```

| Option | Description |
| --- | --- |
| `-p, --project <tsconfig>` | tsconfig used to compile. Defaults to `tsconfig.build.json`, then `tsconfig.json`. |
| `--out-dir <dir>` | Output folder where the manifest is written, i.e. the `basePath` of the built app. It does not change where `tsc` writes the files. Defaults to the `outDir` of the tsconfig. |
| `--no-manifest` | Compile only, without generating the manifest. The manifest of a previous build is removed. |

## Generate the OpenAPI document

`axispark openapi` loads the module that creates the application, initializes it without listening on a port, and writes the document of the `OpenApiPlugin` of `@axisparkjs/openapi`. Use it to generate clients or to compare the document in CI. A `.ts` entry is compiled with the `ts-node` of the project.

```bash
npx axispark openapi --entry src/app.ts --output openapi.json
```

| Option | Description |
| --- | --- |
| `-e, --entry <file>` | Module that creates the application. Defaults to `src/app.ts`. |
| `-o, --output <file>` | File to write: YAML for `.yaml` and `.yml`, JSON otherwise. Defaults to `openapi.json`. |
| `--export <name>` | Name of the export of the module with the application, or the default export. Defaults to `app`. |
| `--format <format>` | `json` or `yaml`, instead of the format of the extension. |
