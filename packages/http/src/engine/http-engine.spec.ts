import { ClientDisconnectedError, ExecutionTransport, ExecutionEngine, ExecutionResult } from '@axisparkjs/engine';
import { HttpEngine } from './http-engine';
import { HttpContext } from '../types';
import { VersionDefinition, VersionMatcher, VersionProcessor } from '../version';
import { RouteDefinition } from '../routes';
import { HostDefinition, HostMatcher, HostProcessor } from '../host';

describe('HttpEngine', () => {
    let httpEngine: HttpEngine;
    let executionEngine: jest.Mocked<ExecutionEngine>;
    let hostProcessor: jest.Mocked<HostProcessor>;
    let versionProcessor: jest.Mocked<VersionProcessor>;
    let hostMatcher: jest.Mocked<HostMatcher>;
    let versionMatcher: jest.Mocked<VersionMatcher>;
    let scopedContainerManager: { create: jest.Mock };
    let logger: { error: jest.Mock; info: jest.Mock };
    let options: { logErrors?: boolean; logHttpResponses?: boolean };

    class UsersController {}
    class AdminController {}

    let response: { isCommitted: jest.Mock; status: jest.Mock; json: jest.Mock };

    const createContext = (): Pick<HttpContext, 'request' | 'response' | 'session'> => ({
        request: {} as any,
        response: response as any,
        session: {} as any
    });

    const createRoute = (target: any, propertyKey: string, versions: string[] = ['*'], hosts: string[] = ['*']) =>
        ({ target, propertyKey, versions, hosts, httpMethod: 'GET', path: '/users' }) as unknown as RouteDefinition;

    beforeEach(() => {
        executionEngine = { execute: jest.fn().mockResolvedValue(undefined) } as unknown as jest.Mocked<ExecutionEngine>;
        hostProcessor = { process: jest.fn() } as unknown as jest.Mocked<HostProcessor>;
        versionProcessor = { process: jest.fn() } as unknown as jest.Mocked<VersionProcessor>;
        hostMatcher = { match: jest.fn() } as unknown as jest.Mocked<HostMatcher>;
        versionMatcher = { match: jest.fn() } as unknown as jest.Mocked<VersionMatcher>;
        scopedContainerManager = { create: jest.fn().mockReturnValue({ scoped: true }) };

        logger = { error: jest.fn().mockResolvedValue(undefined), info: jest.fn().mockResolvedValue(undefined) };
        response = { isCommitted: jest.fn().mockReturnValue(true), status: jest.fn(), json: jest.fn() };
        options = { logErrors: true };

        httpEngine = new HttpEngine(
            executionEngine,
            hostProcessor,
            versionProcessor,
            hostMatcher,
            versionMatcher,
            scopedContainerManager as any,
            logger as any,
            options as any
        );
    });

    describe('errors while sending the response', () => {
        const error = new Error('upstream failed');

        beforeEach(() => {
            const route = createRoute(UsersController, 'download');
            hostMatcher.match.mockReturnValue([route]);
            versionMatcher.match.mockReturnValue(route);
            executionEngine.execute.mockRejectedValue(error);
        });

        it('should log the error with the route instead of throwing it', async () => {
            await expect(httpEngine.execute(createContext(), [])).resolves.toBeUndefined();

            expect(logger.error).toHaveBeenCalledWith('Error while sending the response of UsersController.download: Error -> upstream failed', error);
        });

        it('should not answer again a response that has started', async () => {
            await httpEngine.execute(createContext(), []);

            expect(response.status).not.toHaveBeenCalled();
            expect(response.json).not.toHaveBeenCalled();
        });

        it('should answer 500 in the format of the framework when the response has not started', async () => {
            response.isCommitted.mockReturnValue(false);

            await httpEngine.execute(createContext(), []);

            expect(response.status).toHaveBeenCalledWith(500);
            expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Internal server error', status: 500 }));
        });

        it('should not log the error when logErrors is disabled', async () => {
            options.logErrors = false;

            await expect(httpEngine.execute(createContext(), [])).resolves.toBeUndefined();

            expect(logger.error).not.toHaveBeenCalled();
        });
    });

    describe('log of the responses', () => {
        const execute = async (statusCode: number) => {
            const route = createRoute(UsersController, 'create');
            hostMatcher.match.mockReturnValue([route]);
            versionMatcher.match.mockReturnValue(route);
            const context = { ...createContext(), request: { path: '/users' } as any };
            // The status code is set while the result is processed.
            executionEngine.execute.mockImplementation(async () => {
                Object.assign(response, { statusCode });
                return undefined as any;
            });
            await httpEngine.execute(context, []);
        };

        it('should log the final status code and the path of the response', async () => {
            options.logHttpResponses = true;
            await execute(201);

            expect(logger.info).toHaveBeenCalledWith('HTTP Response: 201 /users');
        });

        it('should not log a response that was not sent, or without the option', async () => {
            await execute(201);
            options.logHttpResponses = true;
            response.isCommitted.mockReturnValue(false);
            await execute(201);

            expect(logger.info).not.toHaveBeenCalled();
        });
    });

    describe('execute', () => {
        it('should process host and version definitions using the original context', async () => {
            const context = createContext();
            const route = createRoute(UsersController, 'list');
            hostMatcher.match.mockReturnValue([route]);
            versionMatcher.match.mockReturnValue(route);

            await httpEngine.execute(context, [route]);

            expect(hostProcessor.process).toHaveBeenCalledWith(expect.any(HostDefinition), context);
            expect(versionProcessor.process).toHaveBeenCalledWith(expect.any(VersionDefinition), context);
        });

        it('should match hosts first and then versions among the host-matched routes', async () => {
            const context = createContext();
            const adminRoute = createRoute(AdminController, 'list', ['*'], ['admin.example.com']);
            const usersRoute = createRoute(UsersController, 'list');
            const hostRoutes = [adminRoute];
            hostMatcher.match.mockReturnValue(hostRoutes);
            versionMatcher.match.mockReturnValue(adminRoute);

            await httpEngine.execute(context, [adminRoute, usersRoute]);

            const [hostMatcherRoutes, hostDefinition] = hostMatcher.match.mock.calls[0];
            expect(hostMatcherRoutes).toEqual([adminRoute, usersRoute]);
            expect(hostDefinition).toBeInstanceOf(HostDefinition);

            const [versionMatcherRoutes, versionDefinition] = versionMatcher.match.mock.calls[0];
            expect(versionMatcherRoutes).toBe(hostRoutes);
            expect(versionDefinition).toBeInstanceOf(VersionDefinition);
        });

        it('should fill the context with the selected route and accepted hosts and versions', async () => {
            const context = createContext();
            const route = createRoute(AdminController, 'list', ['1', '2'], ['admin.example.com']);
            hostMatcher.match.mockReturnValue([route]);
            versionMatcher.match.mockReturnValue(route);

            hostProcessor.process.mockImplementation((host) => host?.setHost('admin.example.com'));
            versionProcessor.process.mockImplementation((version) => version?.setVersion('2'));

            await httpEngine.execute(context, [route]);

            expect(executionEngine.execute).toHaveBeenCalledTimes(1);
            const filledContext = executionEngine.execute.mock.calls[0][0] as HttpContext;
            expect(filledContext).toMatchObject({
                request: context.request,
                response: context.response,
                session: context.session,
                scopedContainer: { scoped: true },
                transport: ExecutionTransport.Http,
                target: AdminController,
                propertyKey: 'list',
                error: undefined
            });
            expect(filledContext.host?.host).toBe('admin.example.com');
            expect(filledContext.host?.isHostAccepted()).toBe(true);
            expect(filledContext.version?.version).toBe('2');
            expect(filledContext.version?.isVersionAccepted()).toBe(true);
        });

        it('should mark the host and version as not accepted when they do not match the route', async () => {
            const route = createRoute(AdminController, 'list', ['1'], ['admin.example.com']);
            hostMatcher.match.mockReturnValue([route]);
            versionMatcher.match.mockReturnValue(route);
            hostProcessor.process.mockImplementation((host) => host?.setHost('api.example.com'));
            versionProcessor.process.mockImplementation((version) => version?.setVersion('2'));

            await httpEngine.execute(createContext(), [route]);

            const filledContext = executionEngine.execute.mock.calls[0][0] as HttpContext;
            expect(filledContext.host?.isHostAccepted()).toBe(false);
            expect(filledContext.version?.isVersionAccepted()).toBe(false);
        });

        it('should create a scoped container for each execution', async () => {
            const route = createRoute(UsersController, 'list');
            hostMatcher.match.mockReturnValue([route]);
            versionMatcher.match.mockReturnValue(route);

            await httpEngine.execute(createContext(), [route]);
            await httpEngine.execute(createContext(), [route]);

            expect(scopedContainerManager.create).toHaveBeenCalledTimes(2);
        });

        it('should execute in the order process, match and execute', async () => {
            const route = createRoute(UsersController, 'list');
            const calls: string[] = [];
            hostProcessor.process.mockImplementation(() => void calls.push('process-host'));
            versionProcessor.process.mockImplementation(() => void calls.push('process-version'));
            hostMatcher.match.mockImplementation(() => {
                calls.push('match-host');
                return [route];
            });
            versionMatcher.match.mockImplementation(() => {
                calls.push('match-version');
                return route;
            });
            executionEngine.execute.mockImplementation(async () => {
                calls.push('execute');
                return { outcome: 'success', cacheHit: false };
            });

            await httpEngine.execute(createContext(), [route]);

            expect(calls).toEqual(['process-host', 'process-version', 'match-host', 'match-version', 'execute']);
        });

        it('should propagate an error when host processing fails', async () => {
            const error = new Error('Host processing failed');
            hostProcessor.process.mockImplementation(() => {
                throw error;
            });

            await expect(httpEngine.execute(createContext(), [])).rejects.toThrow(error);

            expect(versionProcessor.process).not.toHaveBeenCalled();
            expect(executionEngine.execute).not.toHaveBeenCalled();
        });

        it('should propagate an error when version processing fails', async () => {
            const error = new Error('Version processing failed');
            versionProcessor.process.mockImplementation(() => {
                throw error;
            });

            await expect(httpEngine.execute(createContext(), [])).rejects.toThrow(error);

            expect(hostMatcher.match).not.toHaveBeenCalled();
            expect(executionEngine.execute).not.toHaveBeenCalled();
        });

        it('should propagate an error when route matching fails', async () => {
            const error = new Error('No route');
            hostMatcher.match.mockImplementation(() => {
                throw error;
            });

            await expect(httpEngine.execute(createContext(), [])).rejects.toThrow(error);

            expect(versionMatcher.match).not.toHaveBeenCalled();
            expect(executionEngine.execute).not.toHaveBeenCalled();
        });
    });
    describe('context of the adapter', () => {
        it('should fill the context of the adapter in place, keeping its getters', async () => {
            class Controller {}
            const route = createRoute(Controller, 'find');
            hostMatcher.match.mockReturnValue([route]);
            versionMatcher.match.mockReturnValue(route);
            const read = jest.fn().mockReturnValue('session');
            const context: any = { request: { headers: {}, method: 'GET', path: '/users' }, response };
            Object.defineProperty(context, 'session', { get: read, enumerable: true });

            await httpEngine.execute(context, [route]);

            const executed = executionEngine.execute.mock.calls[0][0];
            expect(executed).toBe(context);
            expect(executed).toMatchObject({ target: Controller, propertyKey: 'find', transport: 'http', error: undefined });
            expect(read).not.toHaveBeenCalled();
        });
    });

    describe('single unrestricted route', () => {
        class Controller {}
        const context = () => ({ request: { headers: {}, path: '/users', method: 'GET' }, response, session: {} }) as any;

        it('should skip the host and version matching for a single route that accepts every host without versions', async () => {
            const route = createRoute(Controller, 'find', [], ['*']);

            await httpEngine.execute(context(), [route]);
            await httpEngine.execute(context(), [route]);

            expect(hostProcessor.process).not.toHaveBeenCalled();
            expect(versionProcessor.process).not.toHaveBeenCalled();
            expect(hostMatcher.match).not.toHaveBeenCalled();
            expect(versionMatcher.match).not.toHaveBeenCalled();
            expect(executionEngine.execute).toHaveBeenCalledWith(
                expect.objectContaining({ target: Controller, propertyKey: 'find', host: undefined, version: undefined })
            );
        });

        it('should match the host and the version when the route has hosts, versions or other routes', async () => {
            for (const routes of [
                [createRoute(Controller, 'find', [], ['api.example.com'])],
                [createRoute(Controller, 'find', ['1'], ['*'])],
                [createRoute(Controller, 'find', [], ['*']), createRoute(Controller, 'other', [], ['*'])]
            ]) {
                hostMatcher.match.mockReturnValue(routes);
                versionMatcher.match.mockReturnValue(routes[0]);

                await httpEngine.execute(context(), routes);
            }

            expect(hostMatcher.match).toHaveBeenCalledTimes(3);
            expect(versionMatcher.match).toHaveBeenCalledTimes(3);
        });
    });

    describe('instrumentation', () => {
        const route = createRoute(UsersController, 'list');

        beforeEach(() => {
            hostMatcher.match.mockReturnValue([route]);
            versionMatcher.match.mockReturnValue(route);
        });

        afterEach(() => {
            HttpEngine.registerInstrumentation(undefined);
        });

        it('should set the chosen route in the context', async () => {
            const context = createContext();

            await httpEngine.execute(context, [route]);

            expect((context as HttpContext).route).toBe(route);
        });

        it('should run the whole request through the instrumentation, before the matching, with the result of the execution', async () => {
            const result: ExecutionResult = { outcome: 'success', cacheHit: true };
            executionEngine.execute.mockResolvedValue(result);
            const calls: string[] = [];
            hostProcessor.process.mockImplementation(() => void calls.push('process-host'));
            let received: ExecutionResult | undefined;
            let routeBefore: unknown = 'unset';
            HttpEngine.registerInstrumentation({
                wrap: async (ctx, next) => {
                    routeBefore = ctx.route;
                    calls.push('wrap');
                    received = await next();
                    calls.push(`end ${String(ctx.route?.propertyKey)}`);
                }
            });

            await httpEngine.execute(createContext(), [route, createRoute(AdminController, 'list')]);

            expect(calls).toEqual(['wrap', 'process-host', 'end list']);
            expect(routeBefore).toBeUndefined();
            expect(received).toBe(result);
        });

        it('should resolve next with an error result when sending the response fails', async () => {
            const error = new Error('stream failed');
            executionEngine.execute.mockRejectedValue(error);
            let received: ExecutionResult | undefined;
            HttpEngine.registerInstrumentation({
                wrap: async (_ctx, next) => {
                    received = await next();
                }
            });

            await expect(httpEngine.execute(createContext(), [route])).resolves.toBeUndefined();

            expect(received).toEqual({ outcome: 'error', error, cacheHit: false });
        });

        it('should resolve next with an aborted result when the client disconnected while the response was sent', async () => {
            const error = new Error('premature close');
            executionEngine.execute.mockImplementation(async (ctx) => {
                const controller = new AbortController();
                controller.abort(new ClientDisconnectedError());
                ctx.signal = controller.signal;
                throw error;
            });
            let received: ExecutionResult | undefined;
            HttpEngine.registerInstrumentation({
                wrap: async (_ctx, next) => {
                    received = await next();
                }
            });

            await httpEngine.execute(createContext(), [route]);

            expect(received).toEqual({ outcome: 'aborted', error, cacheHit: false });
        });

        it('should throw the errors that happen before the execution, also when the instrumentation does not propagate them', async () => {
            const error = new Error('host failed');
            hostProcessor.process.mockImplementation(() => {
                throw error;
            });
            HttpEngine.registerInstrumentation({
                wrap: async (_ctx, next) => {
                    await next().catch(() => undefined);
                }
            });

            await expect(httpEngine.execute(createContext(), [route, createRoute(AdminController, 'list')])).rejects.toBe(error);
        });
    });
});
