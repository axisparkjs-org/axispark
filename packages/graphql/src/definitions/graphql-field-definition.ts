import { ClassType } from '@axisparkjs/common';
import { GraphQLFieldKind } from '../types/graphql-field-kind';
import { GraphQLFieldHandler } from './graphql-field-handler';

/**
 * A class representing the definition of a field of the schema resolved by a handler.
 */
export class GraphQLFieldDefinition {
    constructor(
        /** The class of the handler. */
        public readonly target: ClassType,
        /** The method of the handler. */
        public readonly propertyKey: string | symbol,
        /** The type of the field, such as `Query` or `User`. */
        public readonly parentType: string,
        /** The name of the field, such as `user` or `posts`. */
        public readonly fieldName: string,
        /** The kind of the field. */
        public readonly kind: GraphQLFieldKind,
        /** The function that runs the field through the execution engine. */
        public readonly handler: GraphQLFieldHandler
    ) {}
}
