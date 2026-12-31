import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { ParameterMetadata } from '../metadata/parameter-metadata';

/**
 * A decorator for defining parameters in the dependency injection system.
 * @param parameter The name of the parameter.
 * @param field The field name for the parameter.
 * @returns A parameter decorator.
 */
export function Parameter(parameter: string, field?: string): ParameterDecorator {
    return (target, propertyKey, parameterIndex) => {
        propertyKey = propertyKey as string | symbol;
        const metadata: ParameterMetadata = {
            target: Metadata.normalizeTarget(target),
            parameter,
            parameterIndex,
            field,
            propertyKey
        };

        // A method that overrides another one has its own signature, so the parameters of the parent class are replaced.
        Metadata.append(MetadataKeys.PARAMETER, metadata, target, propertyKey, () => true);
    };
}
