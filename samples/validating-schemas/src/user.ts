import { NestedSchema } from '@axisparkjs/engine';
import { IsEmail, IsInt, IsOptional, IsString, Length, Min, ValidateNested } from 'class-validator';

export class AddressDto {
    @IsString()
    city: string;
}

export class CreateUserDto {
    @IsEmail()
    email: string;

    @IsString()
    @Length(2, 50)
    name: string;

    @IsInt()
    @Min(18)
    age: number;

    @IsOptional()
    @IsString({ groups: ['admin'] })
    role?: string;

    // The class of a single object is inferred from the type of the property.
    @IsOptional()
    @ValidateNested()
    address?: AddressDto;

    // The class of the items of an array is not available at runtime, so it is declared.
    @IsOptional()
    @ValidateNested()
    @NestedSchema(() => AddressDto)
    otherAddresses?: AddressDto[];
}

export interface UserLike {
    email: string;
}
