import { McpServer, McpTool } from '@axisparkjs/mcp';
import { users } from './users';

/** An MCP server served by the MCP plugin next to the GraphQL endpoint. */
@McpServer({ prefix: 'users' })
export class UsersMcp {
    @McpTool('count', { description: 'Count the users' })
    count() {
        return { count: users.length };
    }
}
