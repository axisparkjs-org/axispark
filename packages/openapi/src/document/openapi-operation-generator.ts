import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { RouteDefinition } from '@axisparkjs/http';
import { OpenApiBodyMetadata } from '../metadata/openapi-body-metadata';
import { OpenApiOperationMetadata } from '../metadata/openapi-operation-metadata';
import { OpenApiParameterMetadata } from '../metadata/openapi-parameter-metadata';
import { OpenApiTagsMetadata } from '../metadata/openapi-tags-metadata';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { OpenApiExample } from '../types/openapi-example';

/** Generates the schema of an OpenAPI object metadata, as `OpenApiDocumentGenerator` does for properties and responses. */
export type OpenApiSchemaFactory = (metadata: any) => object;

/** The fields of an operation of the OpenAPI document described by the operation decorators. */
export interface OpenApiOperationDescription {
    operationId: string;
    summary?: string;
    description?: string;
    deprecated?: boolean;
    externalDocs?: { url: string; description?: string };
    tags?: string[];
}

const PARAMETER_FIELDS = ['name', 'in', 'description', 'required', 'deprecated', 'example', 'examples', 'target', 'propertyKey'];
const BODY_FIELDS = ['description', 'required', 'contentType', 'examples', 'target', 'propertyKey'];

/**
 * Applies the operation decorators to the operations of the OpenAPI document: `@OpenApiOperation()`, `@OpenApiTags()`, `@OpenApiExclude()`,
 * the parameter decorators (`@OpenApiParam()`, `@OpenApiQuery()`, `@OpenApiHeader()`, `@OpenApiCookie()`) and `@OpenApiBody()`.
 */
export class OpenApiOperationGenerator {
    constructor(private readonly options: OpenApiPluginOptions) {}

    /**
     * Returns whether a route is hidden from the document with `@OpenApiExclude()`, on the route or on its controller.
     * @param route The route.
     * @returns `true` when the route must not be documented.
     */
    isExcluded(route: RouteDefinition): boolean {
        return Metadata.has(MetadataKeys.OPENAPI_EXCLUDE, route.target, route.propertyKey) || Metadata.has(MetadataKeys.OPENAPI_EXCLUDE, route.target);
    }

    /**
     * Returns the description of the operation of a route.
     * @param route The route.
     * @param operationId The generated operation id, used when `@OpenApiOperation()` does not set one.
     * @param summary The generated summary, used when `@OpenApiOperation()` does not set one and the `defaultSummary` option is enabled.
     * @returns The description of the operation.
     */
    describe(route: RouteDefinition, operationId: string, summary: string): OpenApiOperationDescription {
        const operation = Metadata.get<OpenApiOperationMetadata>(MetadataKeys.OPENAPI_OPERATION, route.target, route.propertyKey);
        return {
            operationId: operation?.operationId ?? operationId,
            summary: operation?.summary ?? (this.options.defaultSummary === false ? undefined : summary),
            description: operation?.description,
            deprecated: operation?.deprecated,
            externalDocs: operation?.externalDocs,
            tags: this.generateTags(route)
        };
    }

    /**
     * Completes the parameters inferred from the signature of a route with the parameter decorators, and adds the parameters that are not in it.
     * @param route The route.
     * @param inferred The parameters inferred from the signature.
     * @param schemaFactory Generates the schema of the parameters that set a `type`.
     * @returns The parameters of the operation.
     */
    generateParameters(route: RouteDefinition, inferred: any[] | undefined, schemaFactory: OpenApiSchemaFactory): any[] | undefined {
        const declared = Metadata.get<OpenApiParameterMetadata[]>(MetadataKeys.OPENAPI_PARAMETER, route.target, route.propertyKey) ?? [];
        if (declared.length === 0) return inferred;

        const parameters = [...(inferred ?? [])];
        for (const metadata of declared) {
            const index = parameters.findIndex((parameter) => parameter.name === metadata.name && parameter.in === metadata.in);
            const current = index >= 0 ? parameters[index] : { name: metadata.name, in: metadata.in };
            const schemaFields = this.omit(metadata, PARAMETER_FIELDS);
            const schema = metadata.type !== undefined ? schemaFactory(schemaFields) : { ...current.schema, ...schemaFields };
            const parameter = {
                ...current,
                description: metadata.description ?? current.description,
                required: metadata.in === 'path' ? true : (metadata.required ?? current.required),
                deprecated: metadata.deprecated ?? current.deprecated,
                example: metadata.example ?? current.example,
                examples: this.generateExamples(metadata.examples) ?? current.examples,
                schema
            };
            if (index >= 0) parameters[index] = parameter;
            else parameters.push(parameter);
        }
        return parameters;
    }

    /**
     * Applies `@OpenApiBody()` to the request body of a route.
     * @param route The route.
     * @param inferred The request body inferred from the `@Body()` parameter.
     * @param schemaFactory Generates the schema of the body when it sets a `type`.
     * @returns The request body of the operation.
     */
    generateRequestBody(route: RouteDefinition, inferred: any, schemaFactory: OpenApiSchemaFactory): any {
        const metadata = Metadata.get<OpenApiBodyMetadata>(MetadataKeys.OPENAPI_BODY, route.target, route.propertyKey);
        if (!metadata) return inferred;

        const inferredSchema = inferred?.content ? (Object.values(inferred.content)[0] as any)?.schema : undefined;
        const schemaFields = this.omit(metadata, BODY_FIELDS);
        const schema = metadata.type !== undefined ? schemaFactory(schemaFields) : { ...inferredSchema, ...schemaFields };
        const contentTypes = [metadata.contentType ?? 'application/json'].flat();
        const examples = this.generateExamples(metadata.examples);

        return {
            description: metadata.description,
            required: metadata.required,
            content: Object.fromEntries(contentTypes.map((contentType) => [contentType, { schema, examples }]))
        };
    }

    /**
     * Returns the named examples of a media type, parameter or body.
     * @param examples The named examples.
     * @returns The OpenAPI Example Objects, or `undefined` without examples.
     */
    generateExamples(examples?: Record<string, OpenApiExample>): Record<string, OpenApiExample> | undefined {
        return examples && Object.keys(examples).length > 0 ? examples : undefined;
    }

    private generateTags(route: RouteDefinition): string[] | undefined {
        const classTags = Metadata.get<OpenApiTagsMetadata>(MetadataKeys.OPENAPI_TAGS, route.target)?.tags ?? [];
        const methodTags = Metadata.get<OpenApiTagsMetadata>(MetadataKeys.OPENAPI_TAGS, route.target, route.propertyKey)?.tags ?? [];
        const tags = [...new Set([...classTags, ...methodTags])];
        if (tags.length > 0) return tags;
        if (this.options.defaultTags === false) return undefined;
        const name = route.target.name.replace(/Controller$/, '');
        return name ? [name] : undefined;
    }

    private omit(metadata: object, fields: string[]): Record<string, unknown> {
        return Object.fromEntries(Object.entries(metadata).filter(([key]) => !fields.includes(key)));
    }
}
