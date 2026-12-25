---
name: new-package
description: Checklist to add a new @axisparkjs/* package to this monorepo. Use when creating a folder in packages/ or splitting a package in two.
---

# Add a package

Use `packages/telemetry` as the reference for a plugin.

1. Create `packages/<name>/` with:
   - `package.json`: copy it and change `name`, `description`, `repository.directory`, `keywords`, the `sonar` project key and the dependencies. Use the current version of the other packages, also for the `@axisparkjs/*` dependencies (exact, without `^`).
   - `jest.config.ts` and `tsconfig.build.json`: copy them unchanged.
   - `PACKAGE.md`: what it does, how to install and register it.
   - `src/index.ts`: the public API.
2. Register the package in the two lists that are not automatic:
   - `tsconfig.json`: both `paths` entries, `@axisparkjs/<name>` and `@axisparkjs/<name>/*`.
   - `.changeset/config.json`: the `fixed` group. Without it, the package gets a different version from the rest.
3. Run `npm install` to link the workspace and update `package-lock.json`.
4. Add a sample in `samples/` and its test in `e2e/`.
5. Add a changeset with every package, including the new one, as `minor`.
6. Check it: `npm run check:packages`, then `prettier`, `lint`, `test:unit` and `build` with `-- --filter=@axisparkjs/<name>`.

The guides of the package go in the `axisparkjs-org/website` repository, in a new folder of `docs/`. Its API reference is generated without configuration.
