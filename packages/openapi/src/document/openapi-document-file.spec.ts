import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OpenApiDocumentDefinition } from './openapi-document-definition';

describe('OpenApiDocumentDefinition.writeToFile', () => {
    const document = new OpenApiDocumentDefinition({ openapi: '3.1.0', info: { title: 'Test', version: '1' } });
    let folder: string;

    beforeEach(async () => {
        folder = await mkdtemp(join(tmpdir(), 'openapi-'));
    });

    afterEach(async () => {
        await rm(folder, { recursive: true, force: true });
    });

    it('should write JSON by default and create the folder', async () => {
        const path = join(folder, 'docs', 'openapi.json');

        await document.writeToFile(path);

        expect(await readFile(path, 'utf8')).toBe(`${document.toJson()}\n`);
    });

    it.each(['openapi.yaml', 'openapi.YML'])('should write YAML for %s', async (file) => {
        const path = join(folder, file);

        await document.writeToFile(path);

        expect(await readFile(path, 'utf8')).toBe(document.toYaml());
    });

    it('should use the given format', async () => {
        const path = join(folder, 'openapi.txt');

        await document.writeToFile(path, 'yaml');

        expect(await readFile(path, 'utf8')).toContain('openapi: 3.1.0');
    });
});
