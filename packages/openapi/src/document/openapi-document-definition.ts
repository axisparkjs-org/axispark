import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { stringify } from 'yaml';

/** The format of a file with the OpenAPI document. */
export type OpenApiDocumentFormat = 'json' | 'yaml';

/**
 * A class for defining the structure of an OpenAPI document.
 */
export class OpenApiDocumentDefinition {
    private readonly document: object;

    constructor(document: object) {
        this.document = document;
    }

    /**
     * Returns the OpenAPI document as an object.
     * @returns The OpenAPI document.
     */
    public toObject(): object {
        return this.document;
    }

    /**
     * Returns the OpenAPI document as a JSON string.
     * @param pretty Whether to format the JSON string with indentation.
     * @returns The OpenAPI document as a JSON string.
     */
    public toJson(pretty = true): string {
        return JSON.stringify(this.document, null, pretty ? 4 : undefined);
    }

    /**
     * Returns the OpenAPI document as a YAML string.
     * @param indent The number of spaces to use for indentation.
     * @returns The OpenAPI document as a YAML string.
     */
    public toYaml(indent = 2): string {
        return stringify(this.document, { indent });
    }

    /**
     * Writes the OpenAPI document to a file, and creates its folder if it does not exist.
     * @param path The path of the file, relative to the current working directory or absolute.
     * @param format The format of the file. By default, `yaml` for the `.yaml` and `.yml` extensions, and `json` for the rest.
     * @returns A promise that resolves when the file is written.
     */
    public async writeToFile(path: string, format?: OpenApiDocumentFormat): Promise<void> {
        const fileFormat = format ?? (['.yaml', '.yml'].includes(extname(path).toLowerCase()) ? 'yaml' : 'json');
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, fileFormat === 'yaml' ? this.toYaml() : `${this.toJson()}\n`, 'utf8');
    }
}
