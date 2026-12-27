import { ASTVisitor, FragmentDefinitionNode, GraphQLError, Kind, SelectionSetNode, ValidationContext, ValidationRule } from 'graphql';

/**
 * A validation rule that rejects the operations whose selections are deeper than a maximum, with the code `BAD_USER_INPUT`. The fields of
 * the introspection (`__schema`, `__type`) are not counted, so the tools can still introspect the schema.
 */
export class GraphQLMaxDepthRule {
    /**
     * @param maxDepth The maximum depth: `{ user { posts { title } } }` has a depth of 3.
     */
    constructor(public readonly maxDepth: number) {}

    /**
     * The validation rule of `graphql-js`.
     */
    public get rule(): ValidationRule {
        return (context: ValidationContext): ASTVisitor => ({
            OperationDefinition: (node) => {
                const fragments = new Map<string, FragmentDefinitionNode>();
                for (const definition of context.getDocument().definitions) {
                    if (definition.kind === Kind.FRAGMENT_DEFINITION) fragments.set(definition.name.value, definition);
                }
                const depth = this.depthOf(node.selectionSet, fragments, new Set());
                if (depth > this.maxDepth) {
                    context.reportError(
                        new GraphQLError(`The operation has a depth of ${depth}, deeper than the maximum of ${this.maxDepth}`, {
                            nodes: [node],
                            extensions: { code: 'BAD_USER_INPUT' }
                        })
                    );
                }
            }
        });
    }

    private depthOf(selectionSet: SelectionSetNode, fragments: Map<string, FragmentDefinitionNode>, visited: Set<string>): number {
        let depth = 0;
        for (const selection of selectionSet.selections) {
            if (selection.kind === Kind.FIELD) {
                if (selection.name.value.startsWith('__')) continue;
                const nested = selection.selectionSet ? this.depthOf(selection.selectionSet, fragments, visited) : 0;
                depth = Math.max(depth, 1 + nested);
            } else if (selection.kind === Kind.INLINE_FRAGMENT) {
                depth = Math.max(depth, this.depthOf(selection.selectionSet, fragments, visited));
            } else {
                const fragment = fragments.get(selection.name.value);
                if (!fragment || visited.has(fragment.name.value)) continue;
                visited.add(fragment.name.value);
                depth = Math.max(depth, this.depthOf(fragment.selectionSet, fragments, visited));
                visited.delete(fragment.name.value);
            }
        }
        return depth;
    }
}
