import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { Args, GraphQLRequest, Info, Parent } from '../implementations';
import { GraphQLContext } from './graphql-context';
import { GraphQLParameter } from './graphql-parameter';

describe('GraphQL parameter decorators', () => {
    class Handler {
        field(
            @Args() _args: unknown,
            @Args('id') _id: string,
            @Parent() _parent: unknown,
            @Info() _info: unknown,
            @GraphQLContext() _context: unknown,
            @GraphQLRequest() _request: unknown
        ) {}
    }

    it('stores the parameters of the handlers', () => {
        const parameters = (Metadata.get<{ parameter: string; field?: string }[]>(MetadataKeys.PARAMETER, Handler, 'field') ?? [])
            .map(({ parameter, field }) => [parameter, field])
            .sort();

        expect(parameters).toEqual(
            [
                [GraphQLParameter.Args, undefined],
                [GraphQLParameter.Args, 'id'],
                [GraphQLParameter.Parent, undefined],
                [GraphQLParameter.Info, undefined],
                [GraphQLParameter.Context, undefined],
                [GraphQLParameter.Request, undefined]
            ].sort()
        );
    });
});
