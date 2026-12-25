import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { stringify } from 'yaml';

/** The format of a file with the AsyncAPI document. */
export type AsyncApiDocumentFormat = 'json' | 'yaml';

/** A generated AsyncAPI document. */
export class AsyncApiDocumentDefinition {
    /**
     * Creates the definition of a document.
     * @param document The AsyncAPI document as an object.
     */
    constructor(private readonly document: Record<string, unknown>) {}

    /**
     * Returns the document as an object.
     * @returns The AsyncAPI document.
     */
    public toObject(): Record<string, unknown> {
        return this.document;
    }

    /**
     * Returns the document as JSON.
     * @param indent The indentation, 2 spaces by default.
     * @returns The JSON document.
     */
    public toJson(indent = 2): string {
        return JSON.stringify(this.document, null, indent);
    }

    /**
     * Returns the document as YAML.
     * @param indent The indentation, 2 spaces by default.
     * @returns The YAML document.
     */
    public toYaml(indent = 2): string {
        return stringify(this.document, { indent });
    }

    /**
     * Writes the document to a file, and creates its folder if it does not exist.
     * @param path The path of the file, relative to the current working directory or absolute.
     * @param format The format of the file. By default, `yaml` for the `.yaml` and `.yml` extensions, and `json` for the rest.
     * @returns A promise that resolves when the file is written.
     */
    public async writeToFile(path: string, format?: AsyncApiDocumentFormat): Promise<void> {
        const fileFormat = format ?? (['.yaml', '.yml'].includes(extname(path).toLowerCase()) ? 'yaml' : 'json');
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, fileFormat === 'yaml' ? this.toYaml() : `${this.toJson()}\n`, 'utf8');
    }
}
