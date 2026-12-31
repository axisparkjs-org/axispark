import { GraphQLObjectType, parse, specifiedRules, subscribe, validate } from 'graphql';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSchema, SDL } from '../../test/schema';
import { GraphQLFieldDefinition } from '../definitions';
import { GraphQLMaxDepthRule } from './graphql-max-depth-rule';
import { GraphQLSchemaBuilder } from './graphql-schema-builder';
import { GraphQLSchemaLoader } from './graphql-schema-loader';

describe('GraphQLSchemaLoader', () => {
    const loader = new GraphQLSchemaLoader();
    let dir: string;

    beforeAll(() => {
        dir = mkdtempSync(join(tmpdir(), 'graphql-schema-'));
        writeFileSync(join(dir, 'b.graphql'), 'type User { id: ID! }');
        writeFileSync(join(dir, 'a.graphql'), 'type Query { user: User }');
    });

    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    it('loads a schema from its SDL', () => {
        expect(loader.load(SDL, dir).getQueryType()?.name).toBe('Query');
    });

    it('loads the files of a glob or of a list of paths in the order of their paths', () => {
        expect(loader.read('*.graphql', dir)).toBe('type Query { user: User }\ntype User { id: ID! }');
        expect(loader.read([join(dir, 'b.graphql'), 'a.graphql', '*.graphql'], dir)).toBe('type Query { user: User }\ntype User { id: ID! }');
        expect(loader.load('*.graphql', dir).getType('User')).toBeDefined();
    });

    it('throws when a path matches no file', () => {
        expect(() => loader.read(['missing/*.graphql'], dir)).toThrow(`The GraphQL schema 'missing/*.graphql' matches no file in ${dir}`);
    });
});

describe('GraphQLSchemaBuilder', () => {
    it('sets resolve on the fields and subscribe with an identity resolve on the subscriptions', async () => {
        const schema = createSchema();
        const handler = jest.fn().mockResolvedValue('value');
        const field = new GraphQLFieldDefinition(class {}, 'user', 'Query', 'user', 'query', handler);
        const subscription = new GraphQLFieldDefinition(class {}, 'events', 'Subscription', 'events', 'subscription', handler);

        new GraphQLSchemaBuilder().build(schema, [field, subscription]);

        const user = (schema.getType('Query') as GraphQLObjectType).getFields().user;
        const events = (schema.getType('Subscription') as GraphQLObjectType).getFields().events;
        await expect(user.resolve?.('parent', { id: '1' }, { state: true } as any, 'info' as any)).resolves.toBe('value');
        expect(handler).toHaveBeenCalledWith({ parent: 'parent', args: { id: '1' }, operation: { state: true }, info: 'info' });
        expect(events.resolve?.(5, {}, {} as any, {} as any)).toBe(5);
        expect(events.subscribe).toBeDefined();

        async function* source() {
            yield 1;
        }
        handler.mockResolvedValue(source());
        const iterator = (await subscribe({ schema, document: parse('subscription { events }') })) as AsyncIterableIterator<unknown>;
        expect(await iterator.next()).toEqual({ done: false, value: { data: { events: 1 } } });
        expect((schema.getType('User') as GraphQLObjectType).getFields().name.resolve).toBeUndefined();
    });
});

describe('GraphQLMaxDepthRule', () => {
    const schema = createSchema();
    const errorsOf = (query: string, maxDepth = 2) => validate(schema, parse(query), [...specifiedRules, new GraphQLMaxDepthRule(maxDepth).rule]);

    it('accepts the documents up to the maximum depth and ignores the introspection', () => {
        expect(errorsOf('{ user(id: "1") { name } users { id } }')).toEqual([]);
        expect(errorsOf('{ __schema { types { fields { name } } } }')).toEqual([]);
        expect(errorsOf('{ ... on Query { user(id: "1") { id } } }')).toEqual([]);
    });

    it('rejects the documents deeper than the maximum, with fragments', () => {
        const [error] = errorsOf('{ user(id: "1") { friends { name } } }');
        expect(error.message).toBe('The operation has a depth of 3, deeper than the maximum of 2');
        expect(error.extensions).toEqual({ code: 'BAD_USER_INPUT' });

        expect(errorsOf('{ user(id: "1") { ...F } } fragment F on User { friends { id } }')).toHaveLength(1);
        expect(errorsOf('{ ... on Query { user(id: "1") { friends { id } } } }')).toHaveLength(1);
    });

    it('stops at the cycles and unknown fragments', () => {
        const rule = new GraphQLMaxDepthRule(10).rule;
        const cyclic = parse('{ user(id: "1") { ...A } } fragment A on User { friends { ...B } } fragment B on User { ...A }');
        expect(validate(schema, cyclic, [rule])).toEqual([]);
        expect(validate(schema, parse('{ user(id: "1") { ...Missing } }'), [rule])).toEqual([]);
    });
});
