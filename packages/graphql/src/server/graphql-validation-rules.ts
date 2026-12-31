import { NoSchemaIntrospectionCustomRule, specifiedRules, ValidationRule } from 'graphql';
import type { GraphQLPluginOptions } from '../plugin/graphql-plugin-options';
import { GraphQLMaxDepthRule } from '../schema/graphql-max-depth-rule';

/**
 * The validation rules of the GraphQL documents: the rules of the specification, the rule that disables the introspection, the maximum
 * depth, and the rules of the `validationRules` option.
 */
export class GraphQLValidationRules {
    /** The validation rules. */
    public readonly rules: readonly ValidationRule[];

    /**
     * @param options The `introspection`, `maxDepth` and `validationRules` options of the plugin.
     */
    constructor(options: Pick<GraphQLPluginOptions, 'introspection' | 'maxDepth' | 'validationRules'>) {
        this.rules = [
            ...specifiedRules,
            ...(options.introspection === false ? [NoSchemaIntrospectionCustomRule] : []),
            ...(options.maxDepth === undefined ? [] : [new GraphQLMaxDepthRule(options.maxDepth).rule]),
            ...(options.validationRules ?? [])
        ];
    }
}
