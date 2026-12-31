import { IsInt, IsOptional, IsString, ValidateNested } from 'class-validator';
import { NestedSchema, Pipe } from '../../decorators';
import { ParameterDefinition } from '../../parameter';
import { SchemaInstantiator } from './schema-instantiator';
import { ValidateSchema, ValidateSchemaPipeStep } from './validate-schema';

class Country {
    @IsString()
    code!: string;
}

class Address {
    @IsString()
    city!: string;

    @IsOptional()
    @ValidateNested()
    country?: Country;
}

class Line {
    @IsInt()
    quantity!: number;

    // A recursive schema: the class is not available when the decorators of its properties run.
    @IsOptional()
    @ValidateNested()
    @NestedSchema(() => Line)
    children?: Line[];
}

class Order {
    @ValidateNested()
    address!: Address;

    @IsOptional()
    @ValidateNested()
    @NestedSchema(() => Address)
    billing?: Address | null;

    @IsOptional()
    @ValidateNested({ each: true })
    @NestedSchema(() => Line)
    lines?: Line[];

    @IsOptional()
    metadata?: Address;
}

class SpecialOrder extends Order {}

class Controller {
    create(@Pipe(ValidateSchema()) _order: Order): void {}
}

describe('Nested schemas', () => {
    const validate = async (value: unknown): Promise<Order> => {
        const parameter = ParameterDefinition.fromMetadata({ target: Controller, propertyKey: 'create', parameterIndex: 0, parameter: 'body' });
        parameter.setValue(value);
        return (await new ValidateSchemaPipeStep().execute(parameter)) as Order;
    };
    const address = { city: 'Madrid' };

    it('should accept valid nested objects and convert them to their class at any depth', async () => {
        const order = await validate({
            address: { ...address, country: { code: 'ES' } },
            billing: address,
            lines: [{ quantity: 1, children: [{ quantity: 2 }] }]
        });

        expect(order).toBeInstanceOf(Order);
        expect(order.address).toBeInstanceOf(Address);
        expect(order.address.country).toBeInstanceOf(Country);
        expect(order.billing).toBeInstanceOf(Address);
        expect(order.lines?.[0]).toBeInstanceOf(Line);
        expect(order.lines?.[0].children?.[0]).toBeInstanceOf(Line);
    });

    it('should report the full path of the errors', async () => {
        const promise = validate({ address: { city: 1, country: { code: 2 } }, lines: [{ quantity: 1 }, { quantity: 1, children: [{ quantity: 'x' }] }] });

        await expect(promise).rejects.toThrow('address.city: city must be a string');
        await expect(promise).rejects.toThrow('address.country.code: code must be a string');
        await expect(promise).rejects.toThrow('lines.1.children.0.quantity: quantity must be an integer number');
    });

    it('should reject the nested values that are not objects', async () => {
        await expect(validate({ address: 'Madrid' })).rejects.toThrow('address: nested property address must be either object or array');
        await expect(validate({ address, lines: ['x'] })).rejects.toThrow('each value in nested property lines must be either object or array');
    });

    it('should not change the received object', async () => {
        const value = { address, lines: [{ quantity: 1 }] };
        await validate(value);

        expect(value.address).not.toBeInstanceOf(Address);
        expect(value.lines[0]).not.toBeInstanceOf(Line);
    });

    it('should keep null, the instances and the properties without @ValidateNested()', async () => {
        const instance = Object.assign(new Address(), address);
        const order = await validate({ address: instance, billing: null, metadata: address });

        expect(order.address).toBe(instance);
        expect(order.billing).toBeNull();
        expect(order.metadata).toBe(address);
    });

    it('should convert the nested properties inherited from a parent class', () => {
        const order = SchemaInstantiator.instantiate(SpecialOrder, { address, lines: [{ quantity: 1 }] }) as SpecialOrder;

        expect(order.address).toBeInstanceOf(Address);
        expect(order.lines?.[0]).toBeInstanceOf(Line);
    });
});
