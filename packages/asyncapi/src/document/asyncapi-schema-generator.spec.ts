import { OpenApiProperty, OpenApiSchema } from '@axisparkjs/openapi';
import { AsyncApiSchemaGenerator } from './asyncapi-schema-generator';

@OpenApiSchema({ name: 'Author', example: [{ name: 'Ada' }] })
class User {
    @OpenApiProperty({ type: 'string', required: true })
    name: string;
}

@OpenApiSchema({ description: 'A message' })
class Message {
    @OpenApiProperty({ type: 'string', name: 'body', required: true, maxLength: 10 })
    text: string;

    @OpenApiProperty({ type: 'number', nullable: true, minimum: 1, exclusiveMinimum: true, maximum: 5, exclusiveMaximum: false })
    score: number;

    @OpenApiProperty({ type: User })
    author: User;

    @OpenApiProperty({ type: 'array', items: [{ type: User }] })
    readers: User[];

    @OpenApiProperty({ type: 'array', items: [{ type: 'string' }, { type: User }] })
    mixed: unknown[];

    @OpenApiProperty({ type: 'array', items: [] })
    anything: unknown[];
}

class Plain {}

describe('AsyncApiSchemaGenerator', () => {
    it('should return the schema of the primitive, reflected and array payloads', () => {
        const generator = new AsyncApiSchemaGenerator();

        expect(generator.payload('integer')).toEqual({ type: 'integer' });
        expect(generator.payload(String)).toEqual({ type: 'string' });
        expect(generator.payload(Number)).toEqual({ type: 'number' });
        expect(generator.payload(Boolean)).toEqual({ type: 'boolean' });
        expect(generator.payload(Object)).toEqual({ type: 'object' });
        expect(generator.payload(Array)).toEqual({ type: 'array' });
        expect(generator.payload(Date)).toEqual({ type: 'string', format: 'date-time' });
        expect(generator.payload(['string'])).toEqual({ type: 'array', items: { type: 'string' } });
        expect(generator.schemas()).toBeUndefined();
    });

    it('should reference the schema classes and generate them with the classes they use', () => {
        const generator = new AsyncApiSchemaGenerator();

        expect(generator.payload([Message])).toEqual({ type: 'array', items: { $ref: '#/components/schemas/Message' } });
        expect(generator.payload(Plain)).toEqual({ $ref: '#/components/schemas/Plain' });
        expect(generator.schemas()).toEqual({
            Message: {
                type: 'object',
                description: 'A message',
                properties: {
                    body: { type: 'string', maxLength: 10 },
                    score: { type: ['number', 'null'], exclusiveMinimum: 1, maximum: 5 },
                    author: { $ref: '#/components/schemas/Author' },
                    readers: { type: 'array', items: { $ref: '#/components/schemas/Author' } },
                    mixed: { type: 'array', items: { oneOf: [{ type: 'string' }, { $ref: '#/components/schemas/Author' }] } },
                    anything: { type: 'array' }
                },
                required: ['body']
            },
            Plain: { type: 'object' },
            Author: { type: 'object', examples: [{ name: 'Ada' }], properties: { name: { type: 'string' } }, required: ['name'] }
        });
    });

    it('should keep an exclusive bound without its limit out of the schema', () => {
        class Score {
            @OpenApiProperty({ type: 'number', exclusiveMaximum: true })
            value: number;
        }
        const generator = new AsyncApiSchemaGenerator();
        generator.payload(Score);

        expect(generator.schemas()?.Score).toEqual({ type: 'object', properties: { value: { type: 'number' } } });
    });
});
