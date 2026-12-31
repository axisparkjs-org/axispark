import { Executable, InstrumentationRunner } from '@axisparkjs/common';
import { HttpContext } from '../types';
import { Inject, Injectable, ScopedContainerManager } from '@axisparkjs/di';
import { Logger } from '@axisparkjs/logger';
import { HTTP_LOGGER, HTTP_OPTIONS } from '../di/tokens';
import { HttpPluginOptions } from '../plugin/http-plugin-options';
import { ErrorHttpResult } from '../implementations/results/http-result';
import { InternalServerError } from '../implementations/errors';
import { ExecutionEngine, ExecutionResult, ExecutionTimeoutError } from '@axisparkjs/engine';
import { VersionProcessor, VersionMatcher, VersionDefinition } from '../version';
import { RouteDefinition } from '../routes';
import { HostDefinition, HostMatcher, HostProcessor } from '../host';
import { ExecutionTransport } from '@axisparkjs/engine';
import { HttpInstrumentation } from './http-instrumentation';

/**
 * A class for handling HTTP engine operations.
 */
@Injectable()
export class HttpEngine implements Executable {
    private static instrumentation?: HttpInstrumentation;

    /* Whether each group of routes can skip the host and version matching, computed once per group. */
    private readonly unrestrictedGroups = new WeakMap<readonly RouteDefinition[], boolean>();

    constructor(
        private readonly executionEngine: ExecutionEngine,
        private readonly hostProcessor: HostProcessor,
        private readonly versionProcessor: VersionProcessor,
        private readonly hostMatcher: HostMatcher,
        private readonly versionMatcher: VersionMatcher,
        private readonly scopedContainerManager: ScopedContainerManager,
        @Inject(HTTP_LOGGER) private readonly logger: Logger,
        @Inject(HTTP_OPTIONS) private readonly options: HttpPluginOptions
    ) {}

    /**
     * Registers the hook that observes every HTTP request, such as the one of the `TelemetryPlugin`. Only one hook is registered: a new one
     * replaces the previous one. Passing undefined removes it. Without a hook, the requests run as usual.
     * @param instrumentation The hook, or undefined to remove it.
     */
    public static registerInstrumentation(instrumentation?: HttpInstrumentation): void {
        this.instrumentation = instrumentation;
    }

    /**
     * Executes the HTTP engine with the provided context.
     * @param context The HTTP context for execution, created by the adapter for this request. It is completed in place with the rest of
     * the properties of the `HttpContext` instead of being copied.
     * @param routes The routes to map which will be executed.
     * When the group has a single route that accepts every host (`*`) and has no versions (versioning disabled), the host and version
     * matching is skipped and `context.host` and `context.version` are `undefined`.
     * The errors that happen after the handler and the filters, while the response is sent (such as a stream that fails), are logged with the route instead of being thrown to the adapter. When the response has not started yet, it is answered with `500`.
     * When an `HttpInstrumentation` is registered, the whole request, from the host and version matching to the response, runs through
     * its `wrap` method.
     */
    public async execute(context: Pick<HttpContext, 'request' | 'response' | 'session'>, routes: RouteDefinition[]): Promise<void> {
        const instrumentation = HttpEngine.instrumentation;
        if (!instrumentation) {
            await this.dispatch(context, routes);
            return;
        }
        await InstrumentationRunner.run(
            (next) => instrumentation.wrap(context, next),
            () => this.dispatch(context, routes)
        );
    }

    private async dispatch(context: Pick<HttpContext, 'request' | 'response' | 'session'>, routes: RouteDefinition[]): Promise<ExecutionResult> {
        let versionRoute: RouteDefinition;
        let hostDefinition: HostDefinition | undefined;
        let versionDefinition: VersionDefinition | undefined;
        if (this.isUnrestricted(routes)) {
            // A single route that accepts every host and has no versions: there is nothing to match, and the guards have nothing to check.
            versionRoute = routes[0];
        } else {
            hostDefinition = new HostDefinition();
            versionDefinition = new VersionDefinition();

            this.hostProcessor.process(hostDefinition, context);
            this.versionProcessor.process(versionDefinition, context);

            const hostRoutes = this.hostMatcher.match(routes, hostDefinition);
            versionRoute = this.versionMatcher.match(hostRoutes, versionDefinition);

            hostDefinition.setAcceptedHosts(versionRoute.hosts);
            versionDefinition.setAcceptedVersions(versionRoute.versions);
        }

        // The context of the adapter is created for this request, so it is filled instead of copied. Its properties, such as a lazy
        // session getter, are kept as they are.
        const filledContext = context as HttpContext;
        filledContext.scopedContainer = this.scopedContainerManager.create();
        filledContext.transport = ExecutionTransport.Http;
        // The engine replaces it with the signal of the execution, aborted when this one is.
        filledContext.signal = context.request.signal ?? new AbortController().signal;
        filledContext.target = versionRoute.target;
        filledContext.propertyKey = versionRoute.propertyKey;
        filledContext.route = versionRoute;
        filledContext.host = hostDefinition;
        filledContext.version = versionDefinition;
        filledContext.error = undefined;

        let result: ExecutionResult;
        try {
            result = await this.executionEngine.execute(filledContext);
        } catch (error) {
            if (!filledContext.response.isCommitted()) {
                await new ErrorHttpResult(new InternalServerError('Internal server error')).process(filledContext);
            }
            if (this.options.logErrors !== false) {
                const route = `${versionRoute.target.name}.${String(versionRoute.propertyKey)}`;
                const { name, message } = error as Error;
                await this.logger.error(`Error while sending the response of ${route}: ${name} -> ${message}`, error as Error);
            }
            result = { outcome: this.isAbandoned(filledContext.signal) ? 'aborted' : 'error', error: error as Error, cacheHit: false };
        }
        await this.logResponse(filledContext);
        return result;
    }

    // It runs after the result is processed, so the status code is final. A client that disconnected before the response receives none.
    private async logResponse({ request, response }: HttpContext): Promise<void> {
        if (!this.options.logHttpResponses || !response.isCommitted()) return;
        await this.logger.info(`HTTP Response: ${response.statusCode} ${request.path}`);
    }

    // The client stopped waiting while the response was sent, so its status code is not meaningful.
    private isAbandoned(signal: AbortSignal | undefined): boolean {
        return signal?.aborted === true && !(signal.reason instanceof ExecutionTimeoutError);
    }

    private isUnrestricted(routes: readonly RouteDefinition[]): boolean {
        let unrestricted = this.unrestrictedGroups.get(routes);
        if (unrestricted === undefined) {
            const [route] = routes;
            unrestricted = routes.length === 1 && route.versions.length === 0 && route.hosts.some((host) => host.trim() === '*');
            this.unrestrictedGroups.set(routes, unrestricted);
        }
        return unrestricted;
    }
}
