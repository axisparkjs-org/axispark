import { ClassType, Metadata, MetadataKeys } from '@axisparkjs/common';
import { ClassRegistry } from '@axisparkjs/di';
import { ExecutionTransport } from '@axisparkjs/engine';
import { SecuredMetadata } from '../metadata/secured-metadata';

/** The metadata of the classes whose methods are the handlers of each transport. */
const HANDLER_CLASSES = [
    [ExecutionTransport.Http, MetadataKeys.CONTROLLER],
    [ExecutionTransport.WebSocket, MetadataKeys.WEBSOCKET],
    [ExecutionTransport.Mcp, MetadataKeys.MCP_SERVER],
    [ExecutionTransport.Grpc, MetadataKeys.GRPC_SERVICE],
    [ExecutionTransport.GraphQL, MetadataKeys.GRAPHQL_RESOLVER]
] as const;

/**
 * Static class that reads the `@Secured()` metadata of the handlers. It does not depend on the authentication of the execution, so a handler
 * is protected although the authenticators do not run on its transport.
 */
export class SecuredTargetsStatic {
    /**
     * Tells whether a handler has `@Secured()`, in its method or in its class.
     * @param target The class of the handler.
     * @param propertyKey The method of the handler.
     * @returns `true` if the handler is secured.
     */
    public isSecured(target: ClassType, propertyKey: string | symbol): boolean {
        return (
            Metadata.get<SecuredMetadata>(MetadataKeys.SECURED, target) !== undefined ||
            Metadata.get<SecuredMetadata>(MetadataKeys.SECURED, target, propertyKey) !== undefined
        );
    }

    /**
     * Gets the registered classes with secured handlers whose transport does not run the authenticators, so every call to them is rejected.
     * @param transports The transports that run the authenticators.
     * @returns The transport and the class of each one.
     */
    public getExcluded(transports: readonly ExecutionTransport[]): { transport: ExecutionTransport; target: ClassType }[] {
        if (transports.includes(ExecutionTransport.All)) return [];

        return HANDLER_CLASSES.filter(([transport]) => !transports.includes(transport)).flatMap(([transport, key]) =>
            ClassRegistry.getWithMetadata(key)
                .filter((target) => this.hasSecuredHandlers(target))
                .map((target) => ({ transport, target }))
        );
    }

    private hasSecuredHandlers(target: ClassType): boolean {
        for (let prototype = target.prototype; prototype && prototype !== Object.prototype; prototype = Object.getPrototypeOf(prototype)) {
            if (Object.getOwnPropertyNames(prototype).some((propertyKey) => this.isSecured(target, propertyKey))) return true;
        }
        return false;
    }
}

/**
 * Reads the `@Secured()` metadata of the handlers.
 */
export const SecuredTargets = new SecuredTargetsStatic();
