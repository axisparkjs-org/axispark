import { Generator, Metadata, MetadataKeys, ClassType } from '@axisparkjs/common';
import { OpenApiDocumentDefinition } from './openapi-document-definition';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { defaultStatusCode, HTTP_OPTIONS, HttpCodeMetadata, HttpPluginOptions, HttpStatusCode, RouteDefinition } from '@axisparkjs/http';
import { OpenApiResponseMetadata } from '../metadata/openapi-response-metadata';
import { OpenApiSchemaMetadata } from '../metadata/openapi-schema-metadata';
import { OpenApiPropertyMetadata } from '../metadata/openapi-property-metadata';
import { ArrayApiObjectMetadata, OpenApiObjectMetadata } from '../metadata/openapi-object-metadata';
import { Inject, Injectable } from '@axisparkjs/di';
import { OPENAPI_OPTIONS } from '../di';
import { ParameterGenerator } from '@axisparkjs/engine';
import { OpenApiFrameworkMetadataGenerator, OpenApiVersionParameter } from './openapi-framework-metadata-generator';
import { OpenApiOperationGenerator } from './openapi-operation-generator';
import { OpenApiSecurityGenerator } from './openapi-security-generator';

/**
 * A generator for creating OpenAPI 3.1 document definitions based on route definitions and metadata.
 * The generator never changes the metadata, and each call of `generate` starts from an empty state, so the same routes always produce the same document.
 */
@Injectable()
export class OpenApiDocumentGenerator implements Generator<OpenApiDocumentDefinition> {
    private schemasToGenerate = new Set<ClassType>();
    private schemasAlreadyGenerated = new Set<ClassType>();
    private operationIds = new Set<string>();
    private routes: RouteDefinition[];
    private readonly frameworkGenerator: OpenApiFrameworkMetadataGenerator;
    private readonly operationGenerator: OpenApiOperationGenerator;
    private readonly securityGenerator: OpenApiSecurityGenerator;

    constructor(
        @Inject(OPENAPI_OPTIONS) private readonly options: OpenApiPluginOptions,
        private readonly parameterGenerator: ParameterGenerator,
        @Inject(HTTP_OPTIONS) httpOptions?: HttpPluginOptions
    ) {
        this.frameworkGenerator = new OpenApiFrameworkMetadataGenerator(options, httpOptions);
        this.operationGenerator = new OpenApiOperationGenerator(options);
        this.securityGenerator = new OpenApiSecurityGenerator(options);
    }

    /**
     * Generates an OpenAPI document definition based on the provided route definitions.
     * @param routes An array of route definitions for which to generate OpenAPI documentation.
     * @returns An `OpenApiDocumentDefinition` instance representing the generated OpenAPI document.
     */
    generate(routes: readonly RouteDefinition[]): OpenApiDocumentDefinition {
        this.schemasToGenerate = new Set<ClassType>();
        this.schemasAlreadyGenerated = new Set<ClassType>();
        this.operationIds = new Set<string>();
        this.routes = routes.flatMap((route) => route.candidates ?? [route]);
        const data: object = {
            openapi: '3.1.0',
            info: {
                title: this.options.info.title,
                version: this.options.info.version,
                description: this.options.info.description,
                termsOfService: this.options.info.termsOfService,
                contact: this.options.info.contact,
                license: this.options.info.license,
                summary: this.options.info.summary
            },
            externalDocs: this.options.info.externalDocs,
            tags: this.options.info.tags,
            servers: this.options.info.servers,
            webhooks: undefined,
            paths: this.generatePaths(),
            components: {
                schemas: this.generateSchemas(),
                securitySchemes: this.securityGenerator.generateSchemes()
            }
        };
        return new OpenApiDocumentDefinition(data);
    }

    private generateSchemas(): any {
        let schemas = {};
        do {
            const filteredSchemas = Array.from(this.schemasToGenerate).filter((schema) => !this.schemasAlreadyGenerated.has(schema));
            this.schemasToGenerate.clear();
            filteredSchemas.forEach((schema) => this.schemasAlreadyGenerated.add(schema));

            const result = filteredSchemas.reduce((acc, schema) => {
                acc[this.generateNameForSchema(schema)] = this.generateSchema(schema);
                return acc;
            }, {} as any);
            schemas = { ...schemas, ...result };
        } while (this.schemasToGenerate.size > 0);

        return schemas;
    }

    private generateSchema(schema: ClassType): any {
        const openApiSchemaMetadata = Metadata.get<OpenApiSchemaMetadata>(MetadataKeys.OPENAPI_SCHEMA, schema);
        const openApiPropertyMetadata = Metadata.get<OpenApiPropertyMetadata[]>(MetadataKeys.OPENAPI_PROPERTY, schema) || [];
        const exampleKey = openApiSchemaMetadata?.example instanceof Array ? 'examples' : 'example';
        const requiredProperties = openApiPropertyMetadata
            .filter((property) => property.required)
            .map((property) => property.name || property.propertyKey.toString());

        return {
            type: 'object',
            description: openApiSchemaMetadata?.description,
            [exampleKey]: openApiSchemaMetadata?.example,
            properties: this.generateProperties(schema),
            required: requiredProperties.length > 0 ? requiredProperties : undefined
        };
    }

    private generateProperties(schema: ClassType): any {
        const openApiPropertiesMetadata = Metadata.get<OpenApiPropertyMetadata[]>(MetadataKeys.OPENAPI_PROPERTY, schema) || [];
        if (openApiPropertiesMetadata.length === 0) return undefined;
        return openApiPropertiesMetadata.reduce((acc, metadata) => {
            const name = metadata.name || metadata.propertyKey.toString();
            acc[name] = this.generateOpenApiObjectFromMetadata(metadata);
            return acc;
        }, {} as any);
    }

    private generatePaths() {
        return this.routes.reduce((acc, route) => {
            const { path, httpMethod, target, propertyKey } = route;
            if (!this.isSpecialCaseRoute(route) && this.operationGenerator.isExcluded(route)) return acc;
            const versionedPaths = this.isSpecialCaseRoute(route)
                ? [{ path: this.transformPathToOpenApiFormat(path) }]
                : this.frameworkGenerator.generatePaths(route, this.transformPathToOpenApiFormat(path));

            for (const { path: openApiPath, versionParameter } of versionedPaths) {
                if (!acc[openApiPath]) acc[openApiPath] = {};

                // The first route of a path and method wins; the next versions only add their values to the version parameter.
                const existing = acc[openApiPath][httpMethod];
                if (existing) {
                    this.mergeVersionParameter(existing, versionParameter);
                    continue;
                }

                const operationId = this.generateOperationId(target, propertyKey);
                const summary = `${httpMethod.toUpperCase()} ${openApiPath} ${target.name}.${propertyKey.toString()}`;
                if (this.isSpecialCaseRoute(route)) {
                    acc[openApiPath][httpMethod] = { operationId, responses: this.generateSpecialCaseResponses(route), summary };
                    continue;
                }

                const security = this.securityGenerator.generate(route);
                const responses = this.frameworkGenerator.generateResponses(route, this.generateResponses(route));
                const schemaFactory = (metadata: any) => this.generateOpenApiObjectFromMetadata(metadata);
                const description = this.operationGenerator.describe(route, operationId, summary);
                const parameters = this.operationGenerator.generateParameters(route, this.generateParameters(route), schemaFactory);
                const requestBody = this.operationGenerator.generateRequestBody(route, this.generateRequestBody(route), schemaFactory);
                acc[openApiPath][httpMethod] = {
                    operationId: description.operationId,
                    responses: Object.keys(security.responses).length > 0 ? { ...security.responses, ...responses } : responses,
                    security: security.security,
                    parameters: versionParameter ? [...(parameters ?? []), versionParameter] : parameters,
                    requestBody,
                    summary: description.summary,
                    description: description.description,
                    deprecated: description.deprecated,
                    externalDocs: description.externalDocs,
                    tags: description.tags
                };
            }

            return acc;
        }, {} as any);
    }

    private mergeVersionParameter(operation: any, versionParameter?: OpenApiVersionParameter): void {
        if (!versionParameter?.schema.enum) return;
        const parameter = (operation.parameters ?? []).find(
            (item: OpenApiVersionParameter) => item.name === versionParameter.name && item.in === versionParameter.in
        );
        if (!parameter?.schema.enum) return;
        parameter.schema.enum = [...new Set([...parameter.schema.enum, ...versionParameter.schema.enum])];
    }

    private generateParameters(route: RouteDefinition) {
        const allowedParameterTypes = ['path', 'header', 'query', 'cookie'];
        let parameters = this.parameterGenerator.generate(undefined, route, false);
        parameters = parameters.filter((parameter) => allowedParameterTypes.includes(parameter.parameter));
        if (parameters.length === 0) return undefined;

        return parameters.map((parameter) => {
            const { parameter: type, propertyKey, field, target, parameterIndex } = parameter;
            const typeMeta = OpenApiDocumentGenerator.extractTypeFromMetadata(target, propertyKey, parameterIndex);
            return {
                name: field ?? propertyKey.toString(),
                in: type,
                schema: {
                    type: this.isPrimitiveType(typeMeta) ? typeMeta : undefined,
                    format: OpenApiDocumentGenerator.extractFormatFromMetadata(target, propertyKey, parameterIndex)
                },
                required: type === 'path' ? true : undefined
            };
        });
    }

    private generateRequestBody(route: RouteDefinition) {
        const allowedParameterTypes = ['body'];
        const allParameters = this.parameterGenerator.generate(undefined, route, false);
        const parameters = allParameters.filter((parameter) => allowedParameterTypes.includes(parameter.parameter));
        const param = parameters[0];
        const typeMeta = param ? OpenApiDocumentGenerator.extractTypeFromMetadata(param.target, param.propertyKey, param.parameterIndex) : undefined;
        const bodySchema = typeMeta && !this.isPrimitiveType(typeMeta) ? { $ref: this.generateReferenceForSchema(typeMeta as ClassType) } : undefined;

        const multipart = this.frameworkGenerator.generateMultipartRequestBody(allParameters, bodySchema);
        if (multipart) return multipart;
        if (parameters.length === 0) return undefined;
        if (this.isPrimitiveType(typeMeta)) return;

        return {
            content: {
                'application/json': {
                    schema: {
                        $ref: this.generateReferenceForSchema(typeMeta as ClassType)
                    }
                }
            }
        };
    }

    private isPrimitiveType(type: any): boolean {
        return type === 'string' || type === 'number' || type === 'integer' || type === 'boolean' || type === 'array';
    }

    private isSpecialCaseRoute(route: RouteDefinition): boolean {
        return route.target.name === 'OpenApiController';
    }

    private generateSpecialCaseResponses(route: RouteDefinition) {
        const regex = /getOpenApi(Json)?(Yaml)?/;
        const match = route.propertyKey.toString().match(regex);
        const format = match ? (match[1] ?? match[2]) : '';
        const isJson = format === 'Json';

        return {
            200: {
                description: `Returns the OpenAPI document in ${format.toUpperCase()} format`,
                content: {
                    [isJson ? 'application/json' : 'text/yaml']: {
                        schema: {
                            type: isJson ? 'object' : 'string'
                        }
                    }
                }
            }
        };
    }

    private generateResponses(route: RouteDefinition) {
        const openApiResponseMetadata = Metadata.get<OpenApiResponseMetadata[]>(MetadataKeys.OPENAPI_RESPONSE, route.target, route.propertyKey) ?? [];
        if (openApiResponseMetadata.length === 0) return this.generateDefaultResponse(route);

        return openApiResponseMetadata.reduce((acc, metadata) => {
            const { examples, ...schemaMetadata } = metadata;
            acc[metadata.statusCode] = {
                description: metadata.description ?? this.describeStatusCode(metadata.statusCode),
                content:
                    metadata.type || examples
                        ? {
                              'application/json': {
                                  schema: metadata.type ? this.generateOpenApiObjectFromMetadata(schemaMetadata) : undefined,
                                  examples: this.operationGenerator.generateExamples(examples)
                              }
                          }
                        : undefined
            };
            return acc;
        }, {} as any);
    }

    private generateDefaultResponse(route: RouteDefinition) {
        const statusCode =
            Metadata.get<HttpCodeMetadata>(MetadataKeys.HTTP_CODE, route.target, route.propertyKey)?.statusCode ?? defaultStatusCode(route.httpMethod);
        return {
            [statusCode]: {
                description: this.describeStatusCode(statusCode)
            }
        };
    }

    private describeStatusCode(statusCode: number | 'default'): string {
        if (statusCode === 'default') return 'Default response';
        const name = HttpStatusCode[statusCode] as string | undefined;
        return name ? name.replace(/([a-z])([A-Z])/g, '$1 $2') : `Response ${statusCode}`;
    }

    private generateOpenApiObjectFromMetadata(metadata: OpenApiPropertyMetadata | OpenApiResponseMetadata | OpenApiObjectMetadata): any {
        const schema = this.generateSchemaWithoutNullable(metadata);
        return metadata.nullable ? this.makeNullable(schema) : schema;
    }

    private generateSchemaWithoutNullable(metadata: OpenApiPropertyMetadata | OpenApiResponseMetadata | OpenApiObjectMetadata): any {
        if (metadata.type === 'array') {
            const items = (metadata as ArrayApiObjectMetadata).items ?? [];
            return {
                type: 'array',
                description: metadata.description,
                items:
                    items.length > 0
                        ? items.length === 1
                            ? this.generateOpenApiObjectFromMetadata(items[0])
                            : { oneOf: items.map((item) => this.generateOpenApiObjectFromMetadata(item)) }
                        : undefined,
                example: metadata.example,
                default: (metadata as ArrayApiObjectMetadata).default,
                minItems: (metadata as ArrayApiObjectMetadata).minItems,
                maxItems: (metadata as ArrayApiObjectMetadata).maxItems,
                uniqueItems: (metadata as ArrayApiObjectMetadata).uniqueItems
            };
        }

        if (!this.isPrimitiveType(metadata.type)) {
            return {
                $ref: this.generateReferenceForSchema(metadata.type as ClassType)
            };
        }

        const { target, propertyKey, name, required, nullable, statusCode, ...rest } = metadata as any;
        return this.normalizeExclusiveBounds(rest);
    }

    private normalizeExclusiveBounds(schema: any): any {
        const result = { ...schema };
        for (const [exclusiveKey, limitKey] of [
            ['exclusiveMinimum', 'minimum'],
            ['exclusiveMaximum', 'maximum']
        ]) {
            if (typeof result[exclusiveKey] !== 'boolean') continue;
            if (result[exclusiveKey] && result[limitKey] !== undefined) {
                result[exclusiveKey] = result[limitKey];
                delete result[limitKey];
            } else delete result[exclusiveKey];
        }
        return result;
    }

    private makeNullable(schema: any): any {
        if (schema.$ref) return { anyOf: [schema, { type: 'null' }] };
        const nullable = { ...schema, type: [schema.type, 'null'] };
        if (Array.isArray(schema.enum) && !schema.enum.includes(null)) nullable.enum = [...schema.enum, null];
        return nullable;
    }

    private transformPathToOpenApiFormat(path: string): string {
        return path.replace(/:([a-zA-Z0-9_]+)/g, '{$1}');
    }

    /**
     * Returns the OpenAPI format implied by the TypeScript type of a property or a parameter: `date-time` for `Date`.
     * @param target The class of the property or method.
     * @param propertyKey The name of the property or method.
     * @param parameterIndex The index of the parameter, for the parameters of a method.
     * @returns The format, or `undefined` when the type does not imply one.
     */
    public static extractFormatFromMetadata(target: ClassType, propertyKey: string | symbol, parameterIndex?: number): string | undefined {
        const type =
            parameterIndex !== undefined
                ? Metadata.get<unknown[]>(MetadataKeys.DESIGN_PARAM_TYPES, target.prototype, propertyKey, false)?.[parameterIndex]
                : Metadata.get<unknown>(MetadataKeys.DESIGN_TYPE, target.prototype, propertyKey, false);
        return type === Date ? 'date-time' : undefined;
    }

    /**
     * Returns the OpenAPI type of a property or a parameter from its TypeScript type.
     * @param target The class of the property or method.
     * @param propertyKey The name of the property or method.
     * @param parameterIndex The index of the parameter, for the parameters of a method.
     * @returns The primitive OpenAPI type, or the class for the other types.
     */
    public static extractTypeFromMetadata(
        target: ClassType,
        propertyKey: string | symbol,
        parameterIndex?: number
    ): 'string' | 'number' | 'array' | 'boolean' | ClassType {
        const methodType = Metadata.get<typeof Object | typeof Array | typeof String | typeof Number | typeof Boolean | typeof Date>(
            MetadataKeys.DESIGN_TYPE,
            target.prototype,
            propertyKey,
            false
        );
        const parameterTypes =
            Metadata.get<(typeof Object | typeof Array | typeof String | typeof Number | typeof Boolean | typeof Date)[]>(
                MetadataKeys.DESIGN_PARAM_TYPES,
                target.prototype,
                propertyKey,
                false
            ) || [];

        const type = parameterIndex !== undefined ? parameterTypes[parameterIndex] : methodType;
        switch (type) {
            case Array:
                return 'array';
            case Date:
            case String:
                return 'string';
            case Number:
                return 'number';
            case Boolean:
                return 'boolean';
            default:
            case Object:
                return type as ClassType;
        }
    }

    private generateOperationId(target: ClassType, propertyKey: string | symbol): string {
        const baseOperationId = `${target.name.toLocaleLowerCase().replace(/controller/i, '')}-${propertyKey.toString().toLocaleLowerCase()}`;
        let operationId = baseOperationId;
        for (let suffix = 2; this.operationIds.has(operationId); suffix++) operationId = `${baseOperationId}-${suffix}`;
        this.operationIds.add(operationId);
        return operationId;
    }

    private generateReferenceForSchema(schema: ClassType): string {
        this.schemasToGenerate.add(schema);
        return `#/components/schemas/${this.generateNameForSchema(schema)}`;
    }

    private generateNameForSchema(schema: ClassType): string {
        const openApiSchemaMetadata = Metadata.get<OpenApiSchemaMetadata>(MetadataKeys.OPENAPI_SCHEMA, schema) as OpenApiSchemaMetadata;
        return openApiSchemaMetadata?.name ?? schema.name;
    }
}
