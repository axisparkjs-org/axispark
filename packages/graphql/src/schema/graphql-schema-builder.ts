import { Injectable } from '@axisparkjs/di';
import { GraphQLObjectType, GraphQLResolveInfo, GraphQLSchema } from 'graphql';
import { GraphQLFieldDefinition } from '../definitions';
import { GraphQLOperationState } from '../types';

/**
 * Sets the resolvers of the decorated fields on the schema. Queries, mutations and the other fields get a `resolve` function, and
 * subscriptions a `subscribe` function with an identity `resolve`. Only the decorated fields run through the engine: the other fields keep
 * the default resolver of `graphql-js`.
 */
@Injectable()
export class GraphQLSchemaBuilder {
    /**
     * Sets the resolvers of the definitions on the fields of the schema.
     * @param schema The schema loaded from the SDL. It is modified.
     * @param definitions The definitions of the decorated fields.
     * @returns The executable schema.
     */
    public build(schema: GraphQLSchema, definitions: GraphQLFieldDefinition[]): GraphQLSchema {
        for (const definition of definitions) {
            const field = (schema.getType(definition.parentType) as GraphQLObjectType).getFields()[definition.fieldName];
            const resolver = (parent: unknown, args: Record<string, unknown>, operation: GraphQLOperationState, info: GraphQLResolveInfo) =>
                definition.handler({ parent, args, operation, info });

            if (definition.kind === 'subscription') {
                field.subscribe = resolver;
                field.resolve = (payload: unknown) => payload;
            } else {
                field.resolve = resolver;
            }
        }
        return schema;
    }
}
