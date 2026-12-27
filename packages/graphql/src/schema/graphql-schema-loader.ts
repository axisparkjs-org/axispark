import { Injectable } from '@axisparkjs/di';
import { buildSchema, GraphQLSchema } from 'graphql';
import { globSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

/**
 * Loads the schema of the GraphQL plugin from its SDL or from its files.
 */
@Injectable()
export class GraphQLSchemaLoader {
    /**
     * Loads the schema.
     * @param schema The SDL, or the paths or globs of the files of the schema. A string without whitespace is a path or a glob.
     * @param basePath The base path of the application, which the relative paths are resolved against.
     * @returns The schema, without resolvers.
     */
    public load(schema: string | string[], basePath: string): GraphQLSchema {
        return buildSchema(this.read(schema, basePath));
    }

    /**
     * Reads the SDL of the schema. The files of the paths and globs are concatenated in the order of their sorted paths.
     * @param schema The SDL, or the paths or globs of the files of the schema.
     * @param basePath The base path of the application.
     * @returns The SDL.
     * @throws Error when a path or a glob matches no file.
     */
    public read(schema: string | string[], basePath: string): string {
        if (typeof schema === 'string' && /\s/.test(schema)) return schema;

        const files = new Set<string>();
        for (const pattern of typeof schema === 'string' ? [schema] : schema) {
            const matches = globSync(pattern, { cwd: basePath }).map((file) => (isAbsolute(file) ? file : join(basePath, file)));
            if (matches.length === 0) throw new Error(`The GraphQL schema '${pattern}' matches no file in ${basePath}`);
            for (const file of matches) files.add(file);
        }
        return [...files]
            .sort()
            .map((file) => readFileSync(file, 'utf8'))
            .join('\n');
    }
}
