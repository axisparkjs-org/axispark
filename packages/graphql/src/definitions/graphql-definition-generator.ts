import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { ClassRegistry, Inject, Injectable } from '@axisparkjs/di';
import { ExecutionTransport } from '@axisparkjs/engine';
import { Logger } from '@axisparkjs/logger';
import { DocumentNode, GraphQLError, GraphQLObjectType, GraphQLSchema, isObjectType, Kind } from 'graphql';
import { GRAPHQL_LOGGER } from '../di/tokens';
import { GraphQLEngine } from '../engine';
import { GraphQLErrorMapper, GraphQLInternalError } from '../implementations/errors';
import { GraphQLFieldMetadata, GraphQLResolverMetadata } from '../metadata';
import { GraphQLContext, GraphQLFieldKind } from '../types';
import { GraphQLDefinitionError } from './graphql-definition-error';
import { GraphQLFieldDefinition } from './graphql-field-definition';
import { GraphQLFieldHandler } from './graphql-field-handler';

/**
 * A generator for creating the GraphQL field definitions of the classes decorated with `@GraphQLResolver()`, checked against the schema.
 */
@Injectable()
export class GraphQLDefinitionGenerator {
    constructor(
        private readonly graphqlEngine: GraphQLEngine,
        @Inject(GRAPHQL_LOGGER) private readonly logger: Logger
    ) {}

    /**
     * Generates the field definitions from the metadata of the scanned classes. The root fields of the schema without a handler are logged
     * with a warning: they resolve to `null`.
     * @param schema The schema of the application.
     * @returns The definitions of the fields resolved by the handlers.
     * @throws GraphQLDefinitionError when a type or a field does not exist in the schema, two methods resolve the same field, a class with
     * `@ResolveField()` has no type in `@GraphQLResolver()`, or the schema has no subscription type for a `@Subscription()`.
     */
    async generate(schema: GraphQLSchema): Promise<GraphQLFieldDefinition[]> {
        const definitions: GraphQLFieldDefinition[] = [];
        const byField = new Map<string, GraphQLFieldDefinition>();

        for (const target of ClassRegistry.getWithMetadata(MetadataKeys.GRAPHQL_RESOLVER)) {
            const resolver = Metadata.get<GraphQLResolverMetadata>(MetadataKeys.GRAPHQL_RESOLVER, target) as GraphQLResolverMetadata;
            for (const metadata of Metadata.get<GraphQLFieldMetadata[]>(MetadataKeys.GRAPHQL_FIELD, target) ?? []) {
                const definition = this.generateField(schema, resolver, metadata);
                const key = `${definition.parentType}.${definition.fieldName}`;
                const previous = byField.get(key);
                if (previous)
                    throw new GraphQLDefinitionError(`Duplicate resolver of '${key}' in ${this.handlerName(previous)} and ${this.handlerName(definition)}`);
                byField.set(key, definition);
                definitions.push(definition);
            }
        }

        for (const root of [schema.getQueryType(), schema.getMutationType(), schema.getSubscriptionType()]) {
            for (const field of Object.keys(root?.getFields() ?? {})) {
                const key = `${root?.name}.${field}`;
                if (!byField.has(key)) await this.logger.warn(`The GraphQL field ${key} has no resolver, so it resolves to null`);
            }
        }
        return definitions;
    }

    private generateField(schema: GraphQLSchema, resolver: GraphQLResolverMetadata, metadata: GraphQLFieldMetadata): GraphQLFieldDefinition {
        const handler = `${metadata.target.name}.${String(metadata.propertyKey)}`;
        const parentType = this.parentTypeOf(schema, resolver, metadata, handler);
        const type = schema.getType(parentType);
        if (!type) throw new GraphQLDefinitionError(`Unknown GraphQL type '${parentType}' in ${handler}`);
        if (!isObjectType(type)) throw new GraphQLDefinitionError(`The GraphQL type '${parentType}' of ${handler} is not an object type`);
        if (!type.getFields()[metadata.name]) throw new GraphQLDefinitionError(`Unknown GraphQL field '${parentType}.${metadata.name}' in ${handler}`);

        const definition: GraphQLFieldDefinition = new GraphQLFieldDefinition(
            metadata.target,
            metadata.propertyKey,
            parentType,
            metadata.name,
            metadata.kind,
            this.createHandler(() => definition)
        );
        return definition;
    }

    private parentTypeOf(schema: GraphQLSchema, resolver: GraphQLResolverMetadata, metadata: GraphQLFieldMetadata, handler: string): string {
        if (metadata.kind === 'field') {
            if (!resolver.type) throw new GraphQLDefinitionError(`${handler} uses @ResolveField(), but its class has no type in @GraphQLResolver()`);
            return resolver.type;
        }

        const roots: Record<Exclude<GraphQLFieldKind, 'field'>, GraphQLObjectType | null | undefined> = {
            query: schema.getQueryType(),
            mutation: schema.getMutationType(),
            subscription: schema.getSubscriptionType()
        };
        const root = roots[metadata.kind];
        if (!root) throw new GraphQLDefinitionError(`${handler} resolves a ${metadata.kind} field, but the schema has no ${metadata.kind} type`);
        return root.name;
    }

    private createHandler(getDefinition: () => GraphQLFieldDefinition): GraphQLFieldHandler {
        return async ({ parent, args, operation, info }) => {
            const definition = getDefinition();
            const document: DocumentNode = { kind: Kind.DOCUMENT, definitions: [info.operation, ...Object.values(info.fragments)] };
            const context: GraphQLContext = {
                operation: { type: info.operation.operation, name: info.operation.name?.value, document, variables: info.variableValues },
                request: operation.request,
                definition,
                parent,
                args,
                info,
                target: definition.target,
                propertyKey: definition.propertyKey,
                scopedContainer: operation.scopedContainer,
                transport: ExecutionTransport.GraphQL,
                signal: operation.signal,
                cancel: operation.cancel,
                error: undefined,
                response: undefined
            };

            const execution = this.graphqlEngine.execute(context).catch(async (error) => {
                await this.logger.error(
                    `Unexpected error resolving the GraphQL field ${this.fieldName(definition)}`,
                    error instanceof Error ? error : undefined
                );
            });
            if (definition.kind === 'subscription') {
                // The execution of a subscription ends with the subscription: the stream is returned as soon as the result is processed.
                await Promise.race([new Promise<void>((resolve) => (context.onResponse = resolve)), execution]);
            } else {
                await execution;
            }

            const response = context.response;
            if (!response) throw this.internalError();
            if (response.error) throw response.error;
            return response.value;
        };
    }

    private internalError(): GraphQLError {
        return GraphQLErrorMapper.toGraphQLError(new GraphQLInternalError('Internal server error'));
    }

    private handlerName(definition: GraphQLFieldDefinition): string {
        return `${definition.target.name}.${String(definition.propertyKey)}`;
    }

    private fieldName(definition: GraphQLFieldDefinition): string {
        return `${definition.parentType}.${definition.fieldName}`;
    }
}
