import { Generator, Metadata, MetadataKeys, ClassType } from '@axisparkjs/common';
import { OpenApiDocumentDefinition } from './openapi-document-definition';
import { OpenApiPluginOptions } from '../plugin/openapi-plugin-options';
import { defaultStatusCode, HttpCodeMetadata, HttpStatusCode, RouteDefinition } from '@axisparkjs/http';
import { OpenApiResponseMetadata } from '../metadata/openapi-response-metadata';
import { OpenApiSchemaMetadata } from '../metadata/openapi-schema-metadata';
import { OpenApiPropertyMetadata } from '../metadata/openapi-property-metadata';
import { ArrayApiObjectMetadata, OpenApiObjectMetadata } from '../metadata/openapi-object-metadata';
import { Inject, Injectable } from '@axisparkjs/di';
import { OPENAPI_OPTIONS } from '../di';
import { ParameterGenerator } from '@axisparkjs/engine';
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
    private readonly securityGenerator: OpenApiSecurityGenerator;

    constructor(
        @Inject(OPENAPI_OPTIONS) private readonly options: OpenApiPluginOptions,
        private readonly parameterGenerator: ParameterGenerator
    ) {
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
            const openApiPath = this.transformPathToOpenApiFormat(path);

            if (!acc[openApiPath]) acc[openApiPath] = {};
            if (acc[openApiPath][httpMethod]) return acc;

            const security = this.isSpecialCaseRoute(route) ? { security: undefined, responses: {} } : this.securityGenerator.generate(route);
            const responses = this.isSpecialCaseRoute(route) ? this.generateSpecialCaseResponses(route) : this.generateResponses(route);
            acc[openApiPath][httpMethod] = {
                operationId: this.generateOperationId(target, propertyKey),
                responses: Object.keys(security.responses).length > 0 ? { ...security.responses, ...responses } : responses,
                security: security.security,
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
        let parameters = this.parameterGenerator.generate(undefined, route, false);
        parameters = parameters.filter((parameter) => allowedParameterTypes.includes(parameter.parameter));
        if (parameters.length === 0) return undefined;
        const param = parameters[0];

        const typeMeta = OpenApiDocumentGenerator.extractTypeFromMetadata(param.target, param.propertyKey, param.parameterIndex);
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
            acc[metadata.statusCode] = {
                description: metadata.description ?? this.describeStatusCode(metadata.statusCode),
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
