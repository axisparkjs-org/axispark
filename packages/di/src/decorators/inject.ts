import { Token } from '../token';
import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { InjectMetadata } from '../metadata';

/**
 * A decorator that marks a parameter as injectable, allowing it to be resolved by the dependency injection container.
 * @param token - The token for the provider to inject.
 * @returns A parameter decorator.
 */
export function Inject(token: Token): ParameterDecorator {
    return (target, _propertyKey, parameterIndex) => {
        const classType = Metadata.normalizeTarget(target);
        const current = Metadata.get<InjectMetadata>(MetadataKeys.INJECT, target);
        // The tokens of the parent class belong to another constructor, so they are not inherited by a class that declares its own.
        const params = new Map(current && current.target === classType ? current.params : undefined);
        params.set(parameterIndex, token);
        const metadata: InjectMetadata = { target: classType, params };
        Metadata.define(MetadataKeys.INJECT, metadata, target);
    };
}
