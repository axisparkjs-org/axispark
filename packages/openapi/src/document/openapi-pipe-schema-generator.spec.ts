import { ClassType } from '@axisparkjs/common';
import {
    Default,
    LowerCase,
    Max,
    MaxLength,
    Min,
    MinLength,
    NotEmpty,
    Optional,
    ParameterDefinition,
    ParseArray,
    ParseBoolean,
    ParseDate,
    ParseEnum,
    ParseFloat,
    ParseInt,
    ParseUuid,
    Pipe,
    Range,
    Regex,
    Trim,
    ValidateSchema
} from '@axisparkjs/engine';
import { OpenApiPipeSchemaGenerator } from './openapi-pipe-schema-generator';

enum Status {
    Open = 'open',
    Closed = 'closed'
}

describe('OpenApiPipeSchemaGenerator', () => {
    const generator = new OpenApiPipeSchemaGenerator();
    const parameter = (target: ClassType, propertyKey: string, parameterIndex = 0) =>
        ParameterDefinition.fromMetadata({ target, propertyKey, parameterIndex, parameter: 'query' } as any);

    it('should return an empty schema without pipes', () => {
        class Controller {
            list(_value: string) {}
        }

        expect(generator.generate(parameter(Controller, 'list'))).toEqual({ schema: {}, required: undefined, validated: false });
    });

    it.each([
        ['ParseInt', ParseInt(), { type: 'integer' }],
        ['ParseFloat', ParseFloat(), { type: 'number' }],
        ['ParseBoolean', ParseBoolean(), { type: 'boolean' }],
        ['ParseDate', ParseDate(), { type: 'string', format: 'date-time' }],
        ['ParseDate dateOnly', ParseDate({ dateOnly: true }), { type: 'string', format: 'date' }],
        ['ParseUuid', ParseUuid(4), { type: 'string', format: 'uuid' }],
        ['ParseEnum', ParseEnum(Status), { type: 'string', enum: ['open', 'closed'] }],
        ['ParseEnum mixed', ParseEnum(['a', 1]), { type: ['string', 'number'], enum: ['a', 1] }],
        ['Min', Min(1), { minimum: 1 }],
        ['Max', Max(9), { maximum: 9 }],
        ['Range', Range(1, 9), { minimum: 1, maximum: 9 }],
        ['MinLength', MinLength(2), { minLength: 2 }],
        ['MaxLength', MaxLength(8), { maxLength: 8 }],
        ['NotEmpty', NotEmpty(), { minLength: 1 }],
        ['Regex', Regex(/^[a-z]+$/), { pattern: '^[a-z]+$' }],
        ['Trim', Trim(), {}],
        ['LowerCase', LowerCase(), {}]
    ])('should map %s', (_, step, schema) => {
        class Controller {
            list(@Pipe(step as any) _value: unknown) {}
        }

        expect(generator.generate(parameter(Controller, 'list')).schema).toEqual(schema);
    });

    it('should map ParseArray with its items and limits', () => {
        class Controller {
            list(@Pipe(ParseArray({ items: ParseInt(), minItems: 1, maxItems: 5, unique: true })) _ids: number[], @Pipe(ParseArray()) _tags: string[]) {}
        }

        expect(generator.generate(parameter(Controller, 'list')).schema).toEqual({
            type: 'array',
            items: { type: 'integer' },
            minItems: 1,
            maxItems: 5,
            uniqueItems: true
        });
        expect(generator.generate(parameter(Controller, 'list', 1)).schema).toEqual({ type: 'array', items: { type: 'string' } });
    });

    it('should map ParseArray with an item step without configuration', () => {
        class Controller {
            list(@Pipe(ParseArray({ items: ParseFloat() })) _values: number[]) {}
        }

        expect(generator.generate(parameter(Controller, 'list')).schema.items).toEqual({ type: 'number' });
    });

    it('should document the default value and make the parameter optional', () => {
        class Controller {
            list(@Pipe(Default(1), ParseInt()) _page: number, @Pipe(Default(undefined)) _other: number) {}
        }

        expect(generator.generate(parameter(Controller, 'list'))).toEqual({ schema: { default: 1, type: 'integer' }, required: false, validated: false });
        expect(generator.generate(parameter(Controller, 'list', 1)).schema).toEqual({});
    });

    it('should decide required with the first step that handles a missing value', () => {
        class Controller {
            list(@Pipe(ParseInt(), Optional()) _a: number, @Pipe(Optional(), ParseInt()) _b: number, @Pipe(Trim(), Min(1)) _c: number) {}
        }

        expect(generator.generate(parameter(Controller, 'list', 0)).required).toBe(true);
        expect(generator.generate(parameter(Controller, 'list', 1)).required).toBe(false);
        expect(generator.generate(parameter(Controller, 'list', 2)).required).toBeUndefined();
    });

    it('should combine the class, method and parameter pipes in the order of the engine', () => {
        @Pipe(Trim)
        class Controller {
            @Pipe(MinLength(2))
            list(@Pipe(MaxLength(3)) _value: string, @Pipe(ValidateSchema()) _body: object) {}
        }

        expect(generator.generate(parameter(Controller, 'list'))).toEqual({ schema: { minLength: 2, maxLength: 3 }, required: undefined, validated: false });
        expect(generator.generate(parameter(Controller, 'list', 1))).toEqual({ schema: { minLength: 2 }, required: true, validated: true });
    });
});
