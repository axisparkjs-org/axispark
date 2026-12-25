import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AsyncApiDocumentDefinition } from './asyncapi-document-definition';

describe('AsyncApiDocumentDefinition', () => {
    const document = new AsyncApiDocumentDefinition({ asyncapi: '3.0.0', info: { title: 'Chat', version: '1' } });
    let folder: string;

    beforeEach(async () => {
        folder = await mkdtemp(join(tmpdir(), 'asyncapi-'));
    });

    afterEach(async () => {
        await rm(folder, { recursive: true, force: true });
    });

    it('should return the document as an object, JSON and YAML', () => {
        expect(document.toObject()).toEqual({ asyncapi: '3.0.0', info: { title: 'Chat', version: '1' } });
        expect(JSON.parse(document.toJson())).toEqual(document.toObject());
        expect(document.toJson(0)).toBe('{"asyncapi":"3.0.0","info":{"title":"Chat","version":"1"}}');
        expect(document.toYaml()).toContain('asyncapi: 3.0.0');
    });

    it('should write the format of the extension, or the given one', async () => {
        await document.writeToFile(join(folder, 'docs', 'asyncapi.json'));
        await document.writeToFile(join(folder, 'asyncapi.YML'));
        await document.writeToFile(join(folder, 'asyncapi.txt'), 'yaml');

        expect(await readFile(join(folder, 'docs', 'asyncapi.json'), 'utf8')).toBe(`${document.toJson()}\n`);
        expect(await readFile(join(folder, 'asyncapi.YML'), 'utf8')).toBe(document.toYaml());
        expect(await readFile(join(folder, 'asyncapi.txt'), 'utf8')).toBe(document.toYaml());
    });
});
