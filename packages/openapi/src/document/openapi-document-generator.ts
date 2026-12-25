import { Generator, Metadata, MetadataKeys, ClassType } from '@axisparkjs/common';
import { OpenApiDocumentDefinition } from './openapi-document-definition';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { defaultStatusCode, HttpCodeMetadata, HttpStatusCode, RouteDefinition } from '@axisparkjs/http';
import { OpenApiResponseMetadata } from '../metadata/openapi-response-metadata';
import { OpenApiSchemaMetadata } from '../metadata/openapi-schema-metadata';
import { OpenApiPropertyMetadata } from '../metadata/openapi-property-metadata';
import { Inject, Injectable } from '@axisparkjs/di';
import { OPENAPI_OPTIONS } from '../di';
import { ParameterGenerator } from '@axisparkjs/engine';
import { OpenApiTypeInference } from './openapi-type-inference';
import { OpenApiObjectMetadata } from '../metadata/openapi-object-metadata';

/**
 * A generator for creating OpenAPI document definitions based on route definitions and metadata.
 */
@Injectable()
export class OpenApiDocumentGenerator implements Generator<OpenApiDocumentDefinition> {
    private readonly schemasToGenerate = new Set<ClassType>();
    private readonly shcemasAlreadyGenerated = new Set<ClassType>();
    private routes: RouteDefinition[];
    private readonly typeInference = new OpenApiTypeInference();
    private enumSchemas = new Map<string, object>();

    constructor(
        @Inject(OPENAPI_OPTIONS) private readonly options: OpenApiPluginOptions,
        private readonly parameterGenerator: ParameterGenerator
    ) {}

    /**
     * Generates an OpenAPI document definition based on the provided route definitions.
     * @param routes An array of route definitions for which to generate OpenAPI documentation.
     * @returns An `OpenApiDocumentDefinition` instance representing the generated OpenAPI document.
     */
    generate(routes: readonly RouteDefinition[]): OpenApiDocumentDefinition {
        this.routes = [...routes];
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
            security: [],
            paths: this.generatePaths(),
            components: {
                schemas: this.generateSchemas()
            }
        };
        return new OpenApiDocumentDefinition(data);
    }

    private generateSchemas(): any {
        let schemas = {};
        do {
            const filteredSchemas = Array.from(this.schemasToGenerate).filter((schema) => !this.shcemasAlreadyGenerated.has(schema));
            this.schemasToGenerate.clear();
            filteredSchemas.forEach((schema) => this.shcemasAlreadyGenerated.add(schema));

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
            metadata.name = undefined;
            acc[name] = this.generateOpenApiObjectFromMetadata(metadata);
            return acc;
        }, {} as any);
    }

    private generatePaths() {
        return this.routes.reduce((acc, route) => {
            const { path, httpMethod, target, propertyKey } = route;
            const openApiPath = this.transformPathToOpenApiFormat(path);

            if (!acc[openApiPath]) acc[openApiPath] = {};

            acc[openApiPath][httpMethod] = {
                operationId: this.generateOperationId(target, propertyKey),
                responses: this.isSpecialCaseRoute(route) ? this.generateSpecialCaseResponses(route) : this.generateResponses(route),
                parameters: this.generateParameters(route),
                requestBody: this.generateRequestBody(route),
                summary: `${httpMethod.toUpperCase()} ${openApiPath} ${target.name}.${propertyKey.toString()}`
            };

            return acc;
        }, {} as any);
    }

    private generateParameters(route: RouteDefinition) {
        const allowedParameterTypes = ['path', 'header', 'query', 'cookie'];
        let parameters = this.parameterGenerator.generate(undefined, route, false);
        parameters = parameters.filter((parameter) => allowedParameterTypes.includes(parameter.parameter));
        if (parameters.length === 0) return undefined;

        return parameters.map((parameter) => {
            const { parameter: type, propertyKey, field, target, parameterIndex } = parameter;
            const typeMeta = OpenApiDocumentGenerator.extractTypeFromMetadata(target, propertyKey, parameterIndex);
            const designType = Metadata.get<unknown[]>(MetadataKeys.DESIGN_PARAM_TYPES, target.prototype, propertyKey, false)?.[parameterIndex];
            const isSchema = !this.isPrimitiveType(typeMeta) && typeof typeMeta === 'function' && this.typeInference.isSchema(typeMeta);
            const isArray = typeMeta === 'array';
            return {
                name: field ?? propertyKey.toString(),
                in: type,
                schema: isSchema
                    ? { $ref: this.generateReferenceForSchema(typeMeta as ClassType) }
                    : {
                          type: this.isPrimitiveType(typeMeta) ? typeMeta : undefined,
                          format: designType === Date ? 'date-time' : undefined,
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
        let parameters = this.parameterGenerator.generate(undefined, route, false);
        parameters = parameters.filter((parameter) => allowedParameterTypes.includes(parameter.parameter));
        if (parameters.length === 0) return undefined;
        const param = parameters[0];

        const typeMeta = OpenApiDocumentGenerator.extractTypeFromMetadata(param.target, param.propertyKey, param.parameterIndex);
        const isPrimitive = this.isPrimitiveType(typeMeta);
        if (!isPrimitive && (typeMeta === Object || typeMeta === undefined)) return;

        return {
            required: true,
            content: {
                'application/json': {
                    schema: isPrimitive
                        ? { type: typeMeta, items: typeMeta === 'array' ? {} : undefined }
                        : {
                              $ref: this.generateReferenceForSchema(typeMeta as ClassType)
                          }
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
        const inferredResponse = inferred ? { ...inferred, statusCode: this.successStatusCode(route) } : undefined;
        if (inferredResponse) openApiResponseMetadata.push(inferredResponse);
        if (openApiResponseMetadata.length === 0) return undefined;

        return openApiResponseMetadata.reduce((acc, metadata) => {
            acc[metadata.statusCode as number | 'default'] = {
                description: metadata.description ?? (metadata === inferredResponse ? this.describeStatusCode(metadata.statusCode as number) : undefined),
                content: metadata.type
                    ? {
                          'application/json': {
                              schema: this.generateOpenApiObjectFromMetadata(metadata)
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

    private describeStatusCode(statusCode: number): string {
        const name = HttpStatusCode[statusCode] as string | undefined;
        return name ? name.replace(/([a-z])([A-Z])/g, '$1 $2') : `Response ${statusCode}`;
    }

    private generateOpenApiObjectFromMetadata(metadata: OpenApiPropertyMetadata | OpenApiResponseMetadata | OpenApiObjectMetadata): any {
        const composition = this.generateComposition(metadata);
        if (composition) return composition;
        if (metadata.enum !== undefined) return this.generateEnum(metadata);
        if (metadata.type === 'object') return this.generateMap(metadata as any);
        return this.generateTypedSchema(metadata);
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
        const { target, propertyKey, name, required, statusCode, enumName, enum: _enum, items, ...rest } = metadata as any;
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

    private generateTypedSchema(metadata: OpenApiPropertyMetadata | OpenApiResponseMetadata | OpenApiObjectMetadata): any {
        const isPrimitive = this.isPrimitiveType(metadata.type);
        const schemaData = !isPrimitive
            ? {
                  $ref: this.generateReferenceForSchema(metadata.type as ClassType)
              }
            : undefined;

        const isArray = metadata.type === 'array';
        const arrayData = isArray
            ? {
                  type: 'array',
                  items:
                      metadata.items?.length > 0
                          ? metadata.items.length === 1
                              ? {
                                    type: this.isPrimitiveType(metadata.items[0].type) ? metadata.items[0].type : undefined,
                                    $ref: !this.isPrimitiveType(metadata.items[0].type)
                                        ? this.generateReferenceForSchema(metadata.items[0].type as ClassType)
                                        : undefined
                                }
                              : {
                                    oneOf: metadata.items.map((item) => {
                                        const isPrimitive = this.isPrimitiveType(item.type);
                                        return {
                                            type: isPrimitive ? item.type : undefined,
                                            $ref: !isPrimitive ? this.generateReferenceForSchema(item.type as ClassType) : undefined
                                        };
                                    })
                                }
                          : undefined,
                  example: metadata.example,
                  default: metadata.default,
                  minItems: metadata.minItems,
                  maxItems: metadata.maxItems,
                  uniqueItems: metadata.uniqueItems
              }
            : undefined;

        const basicData =
            isPrimitive && !isArray
                ? (() => {
                      const { target, propertyKey, statusCode, discriminator, ...rest } = metadata as any;
                      return rest;
                  })()
                : undefined;

        return {
            ...schemaData,
            ...arrayData,
            ...basicData
        };
    }

    private transformPathToOpenApiFormat(path: string): string {
        return path.replace(/:([a-zA-Z0-9_]+)/g, '{$1}');
    }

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
        return `${target.name.toLocaleLowerCase().replace(/controller/i, '')}-${propertyKey.toString().toLocaleLowerCase()}`;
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
