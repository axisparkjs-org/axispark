import { ClassRegistry } from '@axisparkjs/di';
import { ExecutionTransport } from '@axisparkjs/engine';
import { GraphQLError, parse } from 'graphql';
import { createSchema } from '../../test/schema';
import { GraphQLResolver, Mutation, Query, ResolveField, Subscription } from '../decorators';
import { GraphQLContext } from '../types';
import { GraphQLDefinitionError } from './graphql-definition-error';
import { GraphQLDefinitionGenerator } from './graphql-definition-generator';
import { GraphQLFieldDefinition } from './graphql-field-definition';

@GraphQLResolver()
class RootResolver {
    @Query()
    user() {}

    @Query()
    users() {}

    @Mutation()
    rename() {}

    @Subscription()
    events() {}
}

@GraphQLResolver('User')
class UserResolver {
    @ResolveField()
    friends() {}
}

describe('GraphQLDefinitionGenerator', () => {
    const logger = { warn: jest.fn(), error: jest.fn() };
    const createGenerator = (execute: jest.Mock = jest.fn()) => new GraphQLDefinitionGenerator({ execute } as any, logger as any);
    const register = (...classes: unknown[]) => jest.spyOn(ClassRegistry, 'getWithMetadata').mockReturnValue(classes as any);
    const info = (operation = 'query') => {
        const document = parse(`${operation} Named { user(id: "1") { ...F } } fragment F on User { id }`);
        return {
            operation: document.definitions[0],
            fragments: { F: document.definitions[1] },
            variableValues: { id: '1' }
        } as any;
    };
    const operation = { request: { headers: {}, remoteAddress: '::1' }, scopedContainer: { scoped: true }, signal: new AbortController().signal } as any;

    afterEach(() => {
        jest.restoreAllMocks();
        logger.warn.mockClear();
        logger.error.mockClear();
    });

    it('generates the fields of every resolver and warns about the root fields without resolver', async () => {
        register(RootResolver, UserResolver);
        const definitions = await createGenerator().generate(createSchema());

        expect(
            definitions.map((definition) => [definition.target, definition.propertyKey, definition.parentType, definition.fieldName, definition.kind])
        ).toEqual([
            [RootResolver, 'user', 'Query', 'user', 'query'],
            [RootResolver, 'users', 'Query', 'users', 'query'],
            [RootResolver, 'rename', 'Mutation', 'rename', 'mutation'],
            [RootResolver, 'events', 'Subscription', 'events', 'subscription'],
            [UserResolver, 'friends', 'User', 'friends', 'field']
        ]);
        expect(logger.warn).toHaveBeenCalledTimes(1);
        expect(logger.warn).toHaveBeenCalledWith('The GraphQL field Query.unresolved has no resolver, so it resolves to null');
    });

    it('accepts a resolver without fields and a schema without mutations or subscriptions', async () => {
        @GraphQLResolver()
        class Empty {}
        register(Empty);

        await expect(createGenerator().generate(createSchema('type Query { a: String }'))).resolves.toEqual([]);
    });

    it.each([
        [
            'an unknown type',
            () => {
                @GraphQLResolver('Missing')
                class Invalid {
                    @ResolveField()
                    a() {}
                }
                return Invalid;
            },
            "Unknown GraphQL type 'Missing' in Invalid.a"
        ],
        [
            'a type that is not an object type',
            () => {
                @GraphQLResolver('Item')
                class Invalid {
                    @ResolveField()
                    a() {}
                }
                return Invalid;
            },
            "The GraphQL type 'Item' of Invalid.a is not an object type"
        ],
        [
            'an unknown field',
            () => {
                @GraphQLResolver()
                class Invalid {
                    @Query()
                    missing() {}
                }
                return Invalid;
            },
            "Unknown GraphQL field 'Query.missing' in Invalid.missing"
        ],
        [
            'a field without the type of the class',
            () => {
                @GraphQLResolver()
                class Invalid {
                    @ResolveField()
                    friends() {}
                }
                return Invalid;
            },
            'Invalid.friends uses @ResolveField(), but its class has no type in @GraphQLResolver()'
        ],
        [
            'a duplicate field',
            () => {
                @GraphQLResolver()
                class Invalid {
                    @Query('user')
                    first() {}

                    @Query('user')
                    second() {}
                }
                return Invalid;
            },
            "Duplicate resolver of 'Query.user' in Invalid.first and Invalid.second"
        ]
    ])('throws for %s', async (_name, create, message) => {
        register(create());
        await expect(createGenerator().generate(createSchema())).rejects.toThrow(new GraphQLDefinitionError(message));
    });

    it('throws for a root field without its root type', async () => {
        register(RootResolver);
        await expect(createGenerator().generate(createSchema('type Query { user: String users: String }'))).rejects.toThrow(
            'RootResolver.rename resolves a mutation field, but the schema has no mutation type'
        );
    });

    it('executes the handlers with the context of the field and returns their value', async () => {
        const execute = jest.fn(async (context: GraphQLContext) => {
            context.response = { value: { id: context.args.id } };
        });
        register(RootResolver);
        const [definition] = await createGenerator(execute).generate(createSchema());

        await expect(definition.handler({ parent: undefined, args: { id: '1' }, operation, info: info() })).resolves.toEqual({ id: '1' });
        const context = execute.mock.calls[0][0] as GraphQLContext;
        expect(context).toMatchObject({
            definition,
            target: RootResolver,
            propertyKey: 'user',
            transport: ExecutionTransport.GraphQL,
            scopedContainer: operation.scopedContainer,
            signal: operation.signal,
            request: operation.request,
            operation: { type: 'query', name: 'Named', variables: { id: '1' } }
        });
        expect(context.operation.document.definitions).toHaveLength(2);
    });

    it('throws the errors of the handlers, and an internal error without response', async () => {
        const error = new GraphQLError('Failed');
        const execute = jest.fn(async (context: GraphQLContext) => {
            context.response = { error };
        });
        register(RootResolver);
        const [definition] = await createGenerator(execute).generate(createSchema());

        await expect(definition.handler({ parent: undefined, args: {}, operation, info: info() })).rejects.toBe(error);

        execute.mockRejectedValueOnce(new Error('Broken engine'));
        await expect(definition.handler({ parent: undefined, args: {}, operation, info: info() })).rejects.toThrow('Internal server error');
        expect(logger.error).toHaveBeenCalledWith('Unexpected error resolving the GraphQL field Query.user', expect.any(Error));

        execute.mockRejectedValueOnce('not an error');
        await expect(definition.handler({ parent: undefined, args: {}, operation, info: info() })).rejects.toThrow('Internal server error');
        expect(logger.error).toHaveBeenLastCalledWith('Unexpected error resolving the GraphQL field Query.user', undefined);
    });

    it('returns the stream of a subscription before its execution ends', async () => {
        let finish!: () => void;
        const execute = jest.fn(async (context: GraphQLContext) => {
            context.response = { value: 'stream' };
            context.onResponse?.();
            await new Promise<void>((resolve) => (finish = resolve));
        });
        register(RootResolver);
        const definitions = await createGenerator(execute).generate(createSchema());
        const subscription = definitions.find((definition) => definition.kind === 'subscription') as GraphQLFieldDefinition;

        await expect(subscription.handler({ parent: undefined, args: {}, operation, info: info('subscription') })).resolves.toBe('stream');
        finish();

        execute.mockResolvedValueOnce(undefined);
        await expect(subscription.handler({ parent: undefined, args: {}, operation, info: info('subscription') })).rejects.toThrow('Internal server error');
    });
});
