import { Injectable } from '@axisparkjs/di';
import { Parameter, ParameterDefinition, ParameterResolver } from '@axisparkjs/engine';
import type { GraphQLResolveInfo } from 'graphql';
import { GraphQLContext, GraphQLOperationRequest, GraphQLParameter } from '../../types';

/**
 * A parameter decorator for injecting the arguments of the field. Without a name, it injects every argument as an object; with a name,
 * one argument, or `undefined`. Combine it with `@Pipe(ValidateSchema())` to validate an input.
 * @param name The name of the argument.
 * @returns A parameter decorator.
 */
export const Args = (name?: string) => Parameter(GraphQLParameter.Args, name);
/**
 * A parameter decorator for injecting the parent value of the field: the object whose field is resolved, or `undefined` for root fields.
 * @returns A parameter decorator.
 */
export const Parent = () => Parameter(GraphQLParameter.Parent);
/**
 * A parameter decorator for injecting the `GraphQLResolveInfo` of the field.
 * @returns A parameter decorator.
 */
export const Info = () => Parameter(GraphQLParameter.Info);
/**
 * A parameter decorator for injecting the {@link GraphQLOperationRequest}: the headers, the remote address and, for subscriptions, the
 * connection parameters.
 * @returns A parameter decorator.
 */
export const GraphQLRequest = () => Parameter(GraphQLParameter.Request);

@Injectable()
export class GraphQLArgsResolver implements ParameterResolver<unknown> {
    resolve(context: GraphQLContext, parameter: ParameterDefinition) {
        if (parameter.field === undefined) return context.args;
        return context.args[parameter.field];
    }
}
@Injectable()
export class GraphQLParentResolver implements ParameterResolver<unknown> {
    resolve(context: GraphQLContext) {
        return context.parent;
    }
}
@Injectable()
export class GraphQLInfoResolver implements ParameterResolver<GraphQLResolveInfo> {
    resolve(context: GraphQLContext) {
        return context.info;
    }
}
@Injectable()
export class GraphQLRequestResolver implements ParameterResolver<GraphQLOperationRequest> {
    resolve(context: GraphQLContext) {
        return context.request;
    }
}
@Injectable()
export class GraphQLContextResolver implements ParameterResolver<GraphQLContext> {
    resolve(context: GraphQLContext) {
        return context;
    }
}
