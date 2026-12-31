import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { McpTool } from './mcp-tool';

describe('@McpTool() on a subclass', () => {
    class Base {
        @McpTool({ description: 'First' })
        first(): void {}

        @McpTool({ description: 'Second' })
        second(): void {}
    }

    class Child extends Base {
        @McpTool({ description: 'Other' })
        override first(): void {}

        @McpTool({ description: 'Third' })
        third(): void {}
    }

    const methods = (target: object) =>
        (Metadata.get<{ target: { name: string }; propertyKey: string }[]>(MetadataKeys.MCP_TOOL, target) ?? []).map(
            (x) => `${x.target.name}.${x.propertyKey}`
        );

    it('does not change the metadata of the parent class', () => {
        expect(methods(Base)).toEqual(['Base.first', 'Base.second']);
    });

    it('inherits the methods of the parent class, except the ones that it decorates again', () => {
        expect(methods(Child)).toEqual(['Base.second', 'Child.first', 'Child.third']);
    });
});
