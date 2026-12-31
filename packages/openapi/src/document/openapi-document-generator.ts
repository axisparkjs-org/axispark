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
import { OpenApiTypeInference } from './openapi-type-inference';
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
    private readonly typeInference = new OpenApiTypeInference();
    private enumSchemas = new Map<string, object>();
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
        this.enumSchemas = new Map<string, object>();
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

        for (const [name, enumSchema] of this.enumSchemas) schemas = { ...schemas, [name]: enumSchema };
        return schemas;
    }

    private generateSchema(schema: ClassType): any {
        const openApiSchemaMetadata = this.typeInference.ownSchemaMetadata(schema);
        const parent = this.options.inheritance === 'flatten' ? undefined : this.typeInference.parentSchema(schema);
        const openApiPropertyMetadata = parent ? this.typeInference.ownProperties(schema) : this.typeInference.allProperties(schema);
        const exampleKey = openApiSchemaMetadata?.example instanceof Array ? 'examples' : 'example';
        const requiredProperties = openApiPropertyMetadata
            .filter((property) => property.required)
            .map((property) => property.name || property.propertyKey.toString());

        const objectSchema = {
            type: 'object',
            description: parent ? undefined : openApiSchemaMetadata?.description,
            [exampleKey]: parent ? undefined : openApiSchemaMetadata?.example,
            properties: this.generateProperties(openApiPropertyMetadata),
            required: requiredProperties.length > 0 ? requiredProperties : undefined
        };
        if (!parent) return objectSchema;

        return {
            description: openApiSchemaMetadata?.description,
            [exampleKey]: openApiSchemaMetadata?.example,
            allOf: [{ $ref: this.generateReferenceForSchema(parent) }, objectSchema]
        };
    }

    private generateProperties(openApiPropertiesMetadata: OpenApiPropertyMetadata[]): any {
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
            const isSchema = !this.isPrimitiveType(typeMeta) && typeof typeMeta === 'function' && this.typeInference.isSchema(typeMeta);
            const isArray = typeMeta === 'array';
            return {
                name: field ?? propertyKey.toString(),
                in: type,
                schema: isSchema
                    ? { $ref: this.generateReferenceForSchema(typeMeta as ClassType) }
                    : {
                          type: this.isPrimitiveType(typeMeta) ? typeMeta : undefined,
                          format: OpenApiDocumentGenerator.extractFormatFromMetadata(target, propertyKey, parameterIndex),
                          items: isArray ? {} : undefined
                      },
                required: type === 'path' ? true : undefined,
                style: type === 'query' && isSchema ? 'deepObject' : type === 'query' && isArray ? 'form' : undefined,
                explode: type === 'query' && (isSchema || isArray) ? true : undefined
            };
        });
    }

    private generateRequestBody(route: RouteDefinition) {
        const allowedParameterTypes = ['body'];
        const allParameters = this.parameterGenerator.generate(undefined, route, false);
        const parameters = allParameters.filter((parameter) => allowedParameterTypes.includes(parameter.parameter));
        const param = parameters[0];
        const typeMeta = param ? OpenApiDocumentGenerator.extractTypeFromMetadata(param.target, param.propertyKey, param.parameterIndex) : undefined;
        const isPrimitive = this.isPrimitiveType(typeMeta);
        // `Object` is the type of the parameters without a class, such as interfaces: it has no schema.
        const bodySchema =
            typeMeta !== undefined && typeMeta !== Object && !isPrimitive ? { $ref: this.generateReferenceForSchema(typeMeta as ClassType) } : undefined;

        const multipart = this.frameworkGenerator.generateMultipartRequestBody(allParameters, bodySchema);
        if (multipart) return multipart;
        if (!param || (!isPrimitive && !bodySchema)) return undefined;

        return {
            required: true,
            content: {
                'application/json': {
                    schema: isPrimitive ? { type: typeMeta, items: typeMeta === 'array' ? {} : undefined } : bodySchema
                }
            }
        };
    }

    private isPrimitiveType(type: any): boolean {
        return type === 'string' || type === 'number' || type === 'integer' || type === 'boolean' || type === 'array' || type === 'object';
    }

    private isSpecialCaseRoute(route: RouteDefinition): boolean {
        return route.target.name === 'OpenApiController';
    }

    private generateSpecialCaseResponses(route: RouteDefinition) {
        if (route.propertyKey === 'getOpenApiUi') {
            return { 200: { description: 'Returns the documentation page', content: { 'text/html': { schema: { type: 'string' } } } } };
        }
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
        const allResponseMetadata = Metadata.get<OpenApiResponseMetadata[]>(MetadataKeys.OPENAPI_RESPONSE, route.target, route.propertyKey) ?? [];
        const openApiResponseMetadata = allResponseMetadata.filter((metadata) => metadata.statusCode !== undefined);
        const schemaOnly = allResponseMetadata.find((metadata) => metadata.statusCode === undefined && metadata.type !== undefined);
        const hasSuccess = openApiResponseMetadata.some((metadata) => metadata.statusCode === 'default' || String(metadata.statusCode).startsWith('2'));
        const inferred = hasSuccess ? undefined : (schemaOnly ?? this.inferResponseFromReturnType(route));
        if (inferred) openApiResponseMetadata.push({ ...inferred, statusCode: this.successStatusCode(route) });
        if (openApiResponseMetadata.length === 0) return this.generateDefaultResponse(route);

        return openApiResponseMetadata.reduce((acc, metadata) => {
            const statusCode = metadata.statusCode as number | 'default';
            const { examples, ...schemaMetadata } = metadata;
            acc[statusCode] = {
                description: metadata.description ?? this.describeStatusCode(statusCode),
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

    private inferResponseFromReturnType(route: RouteDefinition): OpenApiResponseMetadata | undefined {
        const type = this.typeInference.returnType(route.target, route.propertyKey);
        if (type === undefined) return undefined;
        return { target: route.target, propertyKey: route.propertyKey, type, items: type === 'array' ? [] : undefined } as OpenApiResponseMetadata;
    }

    private successStatusCode(route: RouteDefinition): number {
        return Metadata.get<HttpCodeMetadata>(MetadataKeys.HTTP_CODE, route.target, route.propertyKey)?.statusCode ?? defaultStatusCode(route.httpMethod);
    }

    private generateComposition(metadata: OpenApiObjectMetadata | OpenApiResponseMetadata): any {
        const key = (['oneOf', 'anyOf', 'allOf'] as const).find((name) => metadata[name] !== undefined);
        if (!key) return undefined;
        const discriminator = metadata.discriminator;
        return {
            description: metadata.description,
            [key]: (metadata[key] as OpenApiObjectMetadata[]).map((item) => this.generateOpenApiObjectFromMetadata(item)),
            discriminator: discriminator
                ? {
                      propertyName: discriminator.propertyName,
                      mapping: discriminator.mapping
                          ? Object.fromEntries(
                                Object.entries(discriminator.mapping).map(([value, schema]) => [
                                    value,
                                    typeof schema === 'string' ? schema : this.generateReferenceForSchema(schema)
                                ])
                            )
                          : undefined
                  }
                : undefined
        };
    }

    private generateEnum(metadata: OpenApiObjectMetadata | OpenApiResponseMetadata): any {
        const values = this.typeInference.enumValues(metadata.enum as NonNullable<OpenApiObjectMetadata['enum']>);
        const inferredType = this.typeInference.enumType(values);
        const declaredType = this.isPrimitiveType(metadata.type) && metadata.type !== 'array' ? metadata.type : undefined;
        const type = declaredType === undefined || (declaredType === 'number' && inferredType === 'integer') ? inferredType : declaredType;
        const { target, propertyKey, name, required, nullable, statusCode, examples, enumName, enum: _enum, items, ...rest } = metadata as any;
        const enumSchema = { type, enum: values };
        if (!enumName) return { ...rest, ...enumSchema };

        this.enumSchemas.set(enumName, enumSchema);
        return { ...rest, type: undefined, $ref: `#/components/schemas/${enumName}` };
    }

    private generateMap(metadata: any): any {
        const { additionalProperties } = metadata;
        return {
            type: 'object',
            description: metadata.description,
            additionalProperties:
                additionalProperties === undefined || typeof additionalProperties === 'boolean'
                    ? (additionalProperties ?? true)
                    : this.generateOpenApiObjectFromMetadata(additionalProperties),
            example: metadata.example,
            minProperties: metadata.minProperties,
            maxProperties: metadata.maxProperties,
            readOnly: metadata.readOnly,
            writeOnly: metadata.writeOnly,
            deprecated: metadata.deprecated
        };
    }

    private generateDefaultResponse(route: RouteDefinition) {
        const statusCode = this.successStatusCode(route);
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
        const composition = this.generateComposition(metadata);
        if (composition) return composition;
        if (metadata.enum !== undefined) return this.generateEnum(metadata);
        if (metadata.type === 'object') return this.generateMap(metadata as any);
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

        const { target, propertyKey, name, required, nullable, statusCode, examples, discriminator, ...rest } = metadata as any;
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
