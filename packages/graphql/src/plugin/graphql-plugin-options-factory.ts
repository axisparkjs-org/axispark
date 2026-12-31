import { Factory } from '@axisparkjs/common';
import { GraphQLPlugin } from './graphql-plugin';
import { GraphQLPluginOptions } from './graphql-plugin-options';

/**
 * A factory class for creating the GraphQL plugin options with their default values, allowing optional overrides.
 */
export class GraphQLPluginOptionsFactoryStatic implements Factory<GraphQLPluginOptions> {
    create(options?: Partial<Omit<GraphQLPluginOptions, 'plugin'>>): GraphQLPluginOptions {
        return {
            plugin: GraphQLPlugin,
            schema: [],
            path: '/graphql',
            useHttpPluginServer: false,
            port: 4000,
            graphiql: false,
            introspection: true,
            maskErrors: true,
            timeout: false,
            timeoutOptions: { time: 5000 },
            rateLimit: false,
            ...options
        };
    }
}

/**
 * A singleton instance of GraphQLPluginOptionsFactoryStatic.
 */
export const GraphQLPluginOptionsFactory = new GraphQLPluginOptionsFactoryStatic();
