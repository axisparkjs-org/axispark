import {
    ArrayMaxSize,
    ArrayMinSize,
    ArrayUnique,
    IsArray,
    IsBoolean,
    IsDate,
    IsDateString,
    IsDefined,
    IsEmail,
    IsEnum,
    IsIn,
    IsInt,
    IsIP,
    IsISO8601,
    IsNegative,
    IsNotEmpty,
    IsNumber,
    IsOptional,
    IsPositive,
    IsString,
    IsUrl,
    IsUUID,
    Length,
    Matches,
    Max,
    MaxLength,
    Min,
    MinLength,
    ValidateIf
} from 'class-validator';
import { OpenApiValidatorSchemaGenerator } from './openapi-validator-schema-generator';

enum Role {
    Admin = 'admin',
    User = 'user'
}

describe('OpenApiValidatorSchemaGenerator', () => {
    const generator = new OpenApiValidatorSchemaGenerator();

    it('should map the class-validator decorators', () => {
        class Dto {
            @IsString() @Length(2, 10) @Matches(/^a/) name: string;
            @IsInt() @Min(1) @Max(5) quantity: number;
            @IsNumber() @IsPositive() price: number;
            @IsNegative() delta: number;
            @IsBoolean() done: boolean;
            @IsEmail() @IsOptional() email?: string;
            @IsUrl() site: string;
            @IsUUID('4') id: string;
            @IsIP('6') ip6: string;
            @IsIP() ip4: string;
            @IsDate() date: Date;
            @IsDateString() day: string;
            @IsISO8601() iso: string;
            @IsEnum(Role) role: Role;
            @IsIn(['a', 'b']) letter: string;
            @MinLength(1) @MaxLength(3) code: string;
            @IsNotEmpty() title: string;
            @IsArray() @ArrayMinSize(1) @ArrayMaxSize(3) @ArrayUnique() tags: string[];
            @IsDefined() anything: unknown;
            @Matches('^b$') other: string;
        }

        const { properties, required } = generator.generate(Dto);

        expect(properties).toEqual({
            name: { type: 'string', minLength: 2, maxLength: 10, pattern: '^a' },
            quantity: { type: 'integer', minimum: 1, maximum: 5 },
            price: { type: 'number', exclusiveMinimum: 0 },
            delta: { exclusiveMaximum: 0 },
            done: { type: 'boolean' },
            email: { type: 'string', format: 'email' },
            site: { type: 'string', format: 'uri' },
            id: { type: 'string', format: 'uuid' },
            ip6: { type: 'string', format: 'ipv6' },
            ip4: { type: 'string', format: 'ipv4' },
            date: { type: 'string', format: 'date-time' },
            day: { type: 'string', format: 'date-time' },
            iso: { type: 'string', format: 'date-time' },
            role: { enum: ['admin', 'user'] },
            letter: { enum: ['a', 'b'] },
            code: { minLength: 1, maxLength: 3 },
            title: { minLength: 1 },
            tags: { type: 'array', minItems: 1, maxItems: 3, uniqueItems: true },
            anything: {},
            other: { pattern: '^b$' }
        });
        expect(required).not.toContain('email');
        expect(required).toContain('anything');
        expect(required).toHaveLength(19);
    });

    it('should apply the constraints with each to the items', () => {
        class Dto {
            @IsString({ each: true }) @MaxLength(5, { each: true }) names: string[];
        }

        expect(generator.generate(Dto).properties.names).toEqual({ type: 'array', items: { type: 'string', maxLength: 5 } });
    });

    it('should ignore the constraints of groups, and treat the conditional validations as optional', () => {
        class Dto {
            @IsInt({ groups: ['create'] }) id: number;
            @ValidateIf(() => true) @IsString() name: string;
        }

        const { properties, required } = generator.generate(Dto);
        expect(properties).toEqual({ name: { type: 'string' } });
        expect(required).toEqual([]);
    });

    it('should return no properties for a class without validators', () => {
        class Dto {}

        expect(generator.generate(Dto)).toEqual({ properties: {}, required: [] });
    });
});
