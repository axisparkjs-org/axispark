import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiParameterLocation, OpenApiParameterMetadata, OpenApiParameterOptions } from '../metadata/openapi-parameter-metadata';

function defineParameter(location: OpenApiParameterLocation, options: OpenApiParameterOptions): MethodDecorator {
    return (target, propertyKey) => {
        const parameters = [...(Metadata.get<OpenApiParameterMetadata[]>(MetadataKeys.OPENAPI_PARAMETER, target, propertyKey) ?? [])];
        // The decorators of a method run from the last one to the first one: add each parameter first to keep the order of the declarations.
        parameters.unshift({ ...(options as object), in: location, target: Metadata.normalizeTarget(target), propertyKey } as OpenApiParameterMetadata);
        Metadata.define(MetadataKeys.OPENAPI_PARAMETER, parameters, target, propertyKey);
    };
}

/**
 * Describes a path parameter of a route. A parameter of the signature with the same name is completed; otherwise, the parameter is added.
 * @param options The name, description, example and schema of the parameter.
 * @returns A method decorator.
 *
 * @example
 * ```ts
 * @Get(':id')
 * @OpenApiParam({ name: 'id', description: 'Todo id', format: 'uuid' })
 * find(@Path('id') id: string) {}
 * ```
 */
export function OpenApiParam(options: OpenApiParameterOptions): MethodDecorator {
    return defineParameter('path', options);
}

/**
 * Describes a query parameter of a route. A parameter of the signature with the same name is completed; otherwise, the parameter is added.
 * @param options The name, description, example and schema of the parameter.
 * @returns A method decorator.
 */
export function OpenApiQuery(options: OpenApiParameterOptions): MethodDecorator {
    return defineParameter('query', options);
}

/**
 * Describes a header of a route. A parameter of the signature with the same name is completed; otherwise, the parameter is added.
 * @param options The name, description, example and schema of the header.
 * @returns A method decorator.
 */
export function OpenApiHeader(options: OpenApiParameterOptions): MethodDecorator {
    return defineParameter('header', options);
}

/**
 * Describes a cookie of a route. A parameter of the signature with the same name is completed; otherwise, the parameter is added.
 * @param options The name, description, example and schema of the cookie.
 * @returns A method decorator.
 */
export function OpenApiCookie(options: OpenApiParameterOptions): MethodDecorator {
    return defineParameter('cookie', options);
}
