import { ResultProcessor } from '../result';
import { ExecutionTimeoutError, TimeoutDefinition, TimeoutProcessor } from '../timeout';
import { CacheDefinition, CacheProcessor } from '../cache';
import { ExecutionContext } from './execution-context';
import { ExecutionEngine } from './execution-engine';
import { HandlerInvoker } from './handler-invoker';
import { ExecutionPlanner } from './execution-planner';
import { ClientDisconnectedError } from './client-disconnected-error';

describe('ExecutionEngine', () => {
    let engine: ExecutionEngine;

    let planGenerator: jest.Mocked<ExecutionPlanner>;
    let handlerInvoker: jest.Mocked<HandlerInvoker>;
    let timeoutProcessor: jest.Mocked<TimeoutProcessor>;
    let resultProcessor: jest.Mocked<ResultProcessor>;
    let cacheProcessor: jest.Mocked<CacheProcessor>;

    let context: ExecutionContext;

    beforeEach(() => {
        jest.useRealTimers();

        planGenerator = {
            plan: jest.fn()
        } as unknown as jest.Mocked<ExecutionPlanner>;

        handlerInvoker = {
            invoke: jest.fn()
        } as unknown as jest.Mocked<HandlerInvoker>;

        timeoutProcessor = {
            process: jest.fn()
        } as unknown as jest.Mocked<TimeoutProcessor>;

        resultProcessor = {
            process: jest.fn()
        } as unknown as jest.Mocked<ResultProcessor>;

        cacheProcessor = {
            process: jest.fn()
        } as unknown as jest.Mocked<CacheProcessor>;

        engine = new ExecutionEngine(planGenerator, handlerInvoker, timeoutProcessor, resultProcessor, cacheProcessor);

        context = {
            target: class Controller {},
            propertyKey: 'execute'
        } as ExecutionContext;
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    describe('execute', () => {
        it('should generate the execution plan', async () => {
            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);
            handlerInvoker.invoke.mockResolvedValue('result');

            await engine.execute(context);

            expect(planGenerator.plan).toHaveBeenCalledTimes(1);
            expect(planGenerator.plan).toHaveBeenCalledWith(context);
        });

        it('should invoke before steps in order', async () => {
            const before1 = {};
            const before2 = {};
            const executionContext = {};

            const plan = {
                before: [before1, before2],
                handler: executionContext,
                catch: [],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined).mockResolvedValueOnce('result');

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(1, before1, context, expect.any(AbortSignal));

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, before2, context, expect.any(AbortSignal));

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(3, executionContext, context, expect.any(AbortSignal));
        });

        it('should invoke the main execution context after before steps', async () => {
            const before = {};
            const executionContext = {};

            const plan = {
                before: [before],
                handler: executionContext,
                catch: [],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockResolvedValueOnce(undefined).mockResolvedValueOnce('result');

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenCalledTimes(2);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, executionContext, context, expect.any(AbortSignal));
        });

        it('should process the result returned by the main handler', async () => {
            const result = {
                value: 'test'
            };

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);
            handlerInvoker.invoke.mockResolvedValue(result);

            await engine.execute(context);

            expect(resultProcessor.process).toHaveBeenCalledTimes(1);
            expect(resultProcessor.process).toHaveBeenCalledWith(result, context);
        });

        it('should process undefined when the main handler returns undefined', async () => {
            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);
            handlerInvoker.invoke.mockResolvedValue(undefined);

            await engine.execute(context);

            expect(resultProcessor.process).toHaveBeenCalledWith(undefined, context);
        });

        it('should execute after steps after successful execution', async () => {
            const after1 = {};
            const after2 = {};

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [after1, after2]
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockResolvedValueOnce('result').mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined);

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, after1, context);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(3, after2, context);

            expect(resultProcessor.process).toHaveBeenCalledWith('result', context);
        });

        it('should set context.error when a before step throws', async () => {
            const error = new Error('Before failed');

            const before = {};

            const plan = {
                before: [before],
                handler: {},
                catch: [],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockRejectedValue(error);

            await engine.execute(context);

            expect(context.error).toBe(error);
            expect(resultProcessor.process).toHaveBeenCalledWith(undefined, context);
        });

        it('should set context.error when the main handler throws', async () => {
            const error = new Error('Execution failed');

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);
            handlerInvoker.invoke.mockRejectedValue(error);

            await expect(engine.execute(context)).resolves.toEqual({ outcome: 'error', error, cacheHit: false });

            expect(context.error).toBe(error);
            expect(resultProcessor.process).toHaveBeenCalledWith(undefined, context);
        });

        it('should invoke a catch step when it accepts the error', async () => {
            const error = new TypeError('Execution failed');

            const catchStep = {
                acceptedErrors: [TypeError]
            };

            const catchResult = 'handled';

            const plan = {
                before: [],
                handler: {},
                catch: [catchStep],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockRejectedValueOnce(error).mockResolvedValueOnce(catchResult);

            await engine.execute(context);

            expect(context.error).toBe(error);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, catchStep, context);

            expect(resultProcessor.process).toHaveBeenCalledWith(catchResult, context);
        });

        it('should not invoke a catch step when it does not accept the error', async () => {
            const error = new TypeError('Execution failed');

            const catchStep = {
                acceptedErrors: [RangeError]
            };

            const plan = {
                before: [],
                handler: {},
                catch: [catchStep],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);
            handlerInvoker.invoke.mockRejectedValue(error);

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenCalledTimes(1);

            expect(resultProcessor.process).toHaveBeenCalledWith(undefined, context);
        });

        it('should try multiple catch steps until one accepts the error', async () => {
            const error = new TypeError('Execution failed');

            const firstCatch = {
                acceptedErrors: [RangeError]
            };

            const secondCatch = {
                acceptedErrors: [TypeError]
            };

            const handledResult = 'handled';

            const plan = {
                before: [],
                handler: {},
                catch: [firstCatch, secondCatch],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockRejectedValueOnce(error).mockResolvedValueOnce(handledResult);

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenCalledTimes(2);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, secondCatch, context);

            expect(resultProcessor.process).toHaveBeenCalledWith(handledResult, context);
        });

        it('should continue checking catch steps when an accepted catch returns undefined', async () => {
            const error = new TypeError('Execution failed');

            const firstCatch = {
                acceptedErrors: [TypeError]
            };

            const secondCatch = {
                acceptedErrors: [TypeError]
            };

            const result = 'handled';

            const plan = {
                before: [],
                handler: {},
                catch: [firstCatch, secondCatch],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockRejectedValueOnce(error).mockResolvedValueOnce(undefined).mockResolvedValueOnce(result);

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, firstCatch, context);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(3, secondCatch, context);

            expect(resultProcessor.process).toHaveBeenCalledWith(result, context);
        });

        it('should stop checking catch steps after a catch returns a result', async () => {
            const error = new TypeError('Execution failed');

            const firstCatch = {
                acceptedErrors: [TypeError]
            };

            const secondCatch = {
                acceptedErrors: [TypeError],
                doSomething: true
            };

            const result = 'handled';

            const plan = {
                before: [],
                handler: {},
                catch: [firstCatch, secondCatch],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockRejectedValueOnce(error).mockResolvedValueOnce(result);

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenCalledTimes(2);

            expect(handlerInvoker.invoke).not.toHaveBeenCalledWith(secondCatch, context);

            expect(resultProcessor.process).toHaveBeenCalledWith(result, context);
        });

        it('should execute after steps after an error', async () => {
            const error = new Error('Execution failed');

            const after = {};

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [after]
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockRejectedValueOnce(error).mockResolvedValueOnce(undefined);

            await engine.execute(context);

            expect(context.error).toBe(error);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, after, context);
        });

        it('should execute after steps when an error is handled by catch', async () => {
            const error = new TypeError('Execution failed');

            const catchStep = {
                acceptedErrors: [TypeError]
            };

            const after = {};

            const plan = {
                before: [],
                handler: {},
                catch: [catchStep],
                after: [after]
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockRejectedValueOnce(error).mockResolvedValueOnce('handled').mockResolvedValueOnce(undefined);

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, catchStep, context);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(3, after, context);

            expect(resultProcessor.process).toHaveBeenCalledWith('handled', context);
        });
    });

    describe('timeout', () => {
        it('should not use the cache processor when the plan has no cache', async () => {
            planGenerator.plan.mockResolvedValue({ before: [], handler: {}, catch: [], after: [] } as any);
            handlerInvoker.invoke.mockResolvedValue('result');

            await engine.execute(context);

            expect(cacheProcessor.process).not.toHaveBeenCalled();
            expect(resultProcessor.process).toHaveBeenCalledWith('result', context);
        });

        it('should run the before steps and let the cache processor invoke the handler when the plan has a cache', async () => {
            const before = {};
            const handler = {};
            const after = {};
            const cache = new CacheDefinition(1_000);
            const calls: string[] = [];
            planGenerator.plan.mockResolvedValue({ before: [before], handler, catch: [], after: [after], cache } as any);
            handlerInvoker.invoke.mockImplementation(async (step) => {
                calls.push(step === before ? 'before' : step === handler ? 'handler' : 'after');
                return step === handler ? 'fresh' : undefined;
            });
            cacheProcessor.process.mockImplementation(async (_definition, _context, invoke) => {
                calls.push('cache');
                return await invoke();
            });

            await engine.execute(context);

            expect(cacheProcessor.process).toHaveBeenCalledWith(cache, context, expect.any(Function));
            expect(calls).toEqual(['before', 'cache', 'handler', 'after']);
            expect(resultProcessor.process).toHaveBeenCalledWith('fresh', context);
        });

        it('should process the cached result without invoking the handler on a cache hit', async () => {
            const before = { name: 'before' };
            const handler = { name: 'handler' };
            const after = { name: 'after' };
            planGenerator.plan.mockResolvedValue({ before: [before], handler, catch: [], after: [after], cache: new CacheDefinition(1_000) } as any);
            cacheProcessor.process.mockResolvedValue('cached');

            await engine.execute(context);

            expect(handlerInvoker.invoke.mock.calls.map(([step]) => step)).toEqual([before, after]);
            expect(resultProcessor.process).toHaveBeenCalledWith('cached', context);
        });

        it('should not reach the cache when a before step throws', async () => {
            const before = {};
            planGenerator.plan.mockResolvedValue({ before: [before], handler: {}, catch: [], after: [], cache: new CacheDefinition(1_000) } as any);
            handlerInvoker.invoke.mockRejectedValue(new Error('Forbidden'));

            await engine.execute(context);

            expect(cacheProcessor.process).not.toHaveBeenCalled();
            expect(context.error).toEqual(new Error('Forbidden'));
        });

        it('should not invoke the timeout processor when there is no timeout', async () => {
            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [],
                timeout: undefined
            };

            planGenerator.plan.mockResolvedValue(plan as any);
            handlerInvoker.invoke.mockResolvedValue('result');

            await engine.execute(context);

            expect(timeoutProcessor.process).not.toHaveBeenCalled();
            expect(resultProcessor.process).toHaveBeenCalledWith('result', context);
        });

        it('should not invoke the timeout processor when execution finishes first', async () => {
            jest.useFakeTimers();

            const timeout = new TimeoutDefinition(1000);

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [],
                timeout
            };

            planGenerator.plan.mockResolvedValue(plan as any);
            handlerInvoker.invoke.mockResolvedValue('result');

            await engine.execute(context);

            expect(timeoutProcessor.process).not.toHaveBeenCalled();
            expect(resultProcessor.process).toHaveBeenCalledWith('result', context);
            expect(jest.getTimerCount()).toBe(0);
        });

        it('should invoke the timeout processor when execution does not finish before timeout', async () => {
            jest.useFakeTimers();

            const timeout = new TimeoutDefinition(1000);

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [],
                timeout
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockImplementation(
                () =>
                    new Promise(() => {
                        // intentionally pending
                    })
            );

            timeoutProcessor.process.mockResolvedValue(undefined);

            const execution = engine.execute(context);

            await Promise.resolve();

            expect(timeoutProcessor.process).not.toHaveBeenCalled();

            jest.advanceTimersByTime(999);
            await Promise.resolve();

            expect(timeoutProcessor.process).not.toHaveBeenCalled();

            jest.advanceTimersByTime(1);
            await execution;

            expect(timeoutProcessor.process).toHaveBeenCalledTimes(1);
            expect(timeoutProcessor.process).toHaveBeenCalledWith(timeout, context);

            expect(resultProcessor.process).toHaveBeenCalledWith(undefined, context);
        });

        it('should wait exactly the configured timeout before processing the timeout', async () => {
            jest.useFakeTimers();

            const timeout = new TimeoutDefinition(5000);

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [],
                timeout
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockImplementation(
                () =>
                    new Promise(() => {
                        // intentionally pending
                    })
            );

            timeoutProcessor.process.mockResolvedValue(undefined);

            const execution = engine.execute(context);

            await Promise.resolve();

            jest.advanceTimersByTime(4999);
            await Promise.resolve();

            expect(timeoutProcessor.process).not.toHaveBeenCalled();

            jest.advanceTimersByTime(1);
            await Promise.resolve();

            expect(timeoutProcessor.process).toHaveBeenCalledWith(timeout, context);

            void execution;
        });

        it('should use the execution result when execution finishes before timeout', async () => {
            jest.useFakeTimers();

            const timeout = new TimeoutDefinition(1000);
            const result = 'execution-result';

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [],
                timeout
            };

            planGenerator.plan.mockResolvedValue(plan as any);
            handlerInvoker.invoke.mockResolvedValue(result);

            await engine.execute(context);

            expect(resultProcessor.process).toHaveBeenCalledWith(result, context);

            expect(timeoutProcessor.process).not.toHaveBeenCalled();
            expect(jest.getTimerCount()).toBe(0);
        });

        it('should process undefined when the timeout wins the race', async () => {
            jest.useFakeTimers();

            const timeout = new TimeoutDefinition(1000);

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [],
                timeout
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockImplementation(
                () =>
                    new Promise(() => {
                        // never resolves
                    })
            );

            timeoutProcessor.process.mockResolvedValue(undefined);

            const execution = engine.execute(context);

            await Promise.resolve();

            jest.advanceTimersByTime(1000);

            await execution;

            expect(timeoutProcessor.process).toHaveBeenCalledWith(timeout, context);

            expect(resultProcessor.process).toHaveBeenCalledWith(undefined, context);
        });

        it('should execute after steps when the timeout wins', async () => {
            jest.useFakeTimers();

            const timeout = new TimeoutDefinition(1000);
            const after = {};

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [after],
                timeout
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke
                .mockImplementationOnce(
                    () =>
                        new Promise(() => {
                            // never resolves
                        })
                )
                .mockResolvedValueOnce(undefined);

            timeoutProcessor.process.mockResolvedValue(undefined);

            const execution = engine.execute(context);

            await Promise.resolve();

            jest.advanceTimersByTime(1000);

            await execution;

            expect(timeoutProcessor.process).toHaveBeenCalledWith(timeout, context);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, after, context);
        });

        it('should handle an error thrown by the timeout processor', async () => {
            jest.useFakeTimers();

            const timeout = new TimeoutDefinition(1000);
            const error = new Error('Timeout processing failed');

            const catchStep = {
                acceptedErrors: [Error]
            };

            const plan = {
                before: [],
                handler: {},
                catch: [catchStep],
                after: [],
                timeout
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke
                .mockImplementationOnce(
                    () =>
                        new Promise(() => {
                            // never resolves
                        })
                )
                .mockResolvedValueOnce('handled');

            timeoutProcessor.process.mockRejectedValue(error);

            const execution = engine.execute(context);

            await Promise.resolve();

            jest.advanceTimersByTime(1000);

            await execution;

            expect(context.error).toBe(error);

            expect(timeoutProcessor.process).toHaveBeenCalledWith(timeout, context);

            expect(handlerInvoker.invoke).toHaveBeenNthCalledWith(2, catchStep, context);

            expect(resultProcessor.process).toHaveBeenCalledWith('handled', context);
        });
    });

    describe('errors', () => {
        it('should propagate an error from plan generation', async () => {
            const error = new Error('Plan generation failed');

            planGenerator.plan.mockRejectedValue(error);

            await expect(engine.execute(context)).rejects.toBe(error);

            expect(handlerInvoker.invoke).not.toHaveBeenCalled();
            expect(resultProcessor.process).not.toHaveBeenCalled();
        });

        it('should propagate an error from the result processor', async () => {
            const error = new Error('Result processing failed');

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: []
            };

            planGenerator.plan.mockResolvedValue(plan as any);
            handlerInvoker.invoke.mockResolvedValue('result');
            resultProcessor.process.mockRejectedValue(error);

            await expect(engine.execute(context)).rejects.toBe(error);
        });

        it('should propagate an error thrown by an after step', async () => {
            const error = new Error('After step failed');

            const plan = {
                before: [],
                handler: {},
                catch: [],
                after: [{}]
            };

            planGenerator.plan.mockResolvedValue(plan as any);

            handlerInvoker.invoke.mockResolvedValueOnce('result').mockRejectedValueOnce(error);

            await expect(engine.execute(context)).rejects.toBe(error);

            expect(resultProcessor.process).not.toHaveBeenCalled();
        });
    });

    describe('signal', () => {
        const plan = (overrides: Record<string, unknown> = {}) => ({ before: [], handler: {}, catch: [], after: [], ...overrides }) as any;
        const abortable = (signal: AbortSignal) =>
            new Promise((_resolve, reject) => {
                signal.addEventListener('abort', () => reject(Object.assign(new Error('This operation was aborted'), { name: 'AbortError' })));
            });

        it('should give a signal of its own to every execution', async () => {
            planGenerator.plan.mockResolvedValue(plan());
            let received: AbortSignal | undefined;
            handlerInvoker.invoke.mockImplementation(async (_step, ctx) => {
                received = ctx.signal;
                return 'result';
            });

            await engine.execute(context);

            expect(received).toBeInstanceOf(AbortSignal);
            expect(received?.aborted).toBe(false);
            expect(context.signal).toBe(received);
        });

        it('should abort the signal with an ExecutionTimeoutError before running the timeout resolver', async () => {
            planGenerator.plan.mockResolvedValue(plan({ timeout: new TimeoutDefinition(10), catch: [{ acceptedErrors: [Error] }] }));
            const timeoutError = new Error('timeout');
            let abortedBeforeResolver = false;
            timeoutProcessor.process.mockImplementation(async (_timeout, ctx) => {
                abortedBeforeResolver = ctx.signal.aborted;
                throw timeoutError;
            });
            handlerInvoker.invoke.mockImplementationOnce(async (_step, ctx) => await abortable(ctx.signal)).mockResolvedValueOnce('timeout response');

            await engine.execute(context);

            expect(abortedBeforeResolver).toBe(true);
            expect(context.signal.reason).toBeInstanceOf(ExecutionTimeoutError);
            expect(context.signal.reason.time).toBe(10);
            expect(context.error).toBe(timeoutError);
            expect(resultProcessor.process).toHaveBeenCalledWith('timeout response', context);
        });

        it('should handle the errors of the handler that fails before the timeout', async () => {
            const error = new Error('failed');
            planGenerator.plan.mockResolvedValue(plan({ timeout: new TimeoutDefinition(1000), catch: [{ acceptedErrors: [Error] }] }));
            handlerInvoker.invoke.mockRejectedValueOnce(error).mockResolvedValueOnce('error response');

            await engine.execute(context);

            expect(context.error).toBe(error);
            expect(context.signal.aborted).toBe(false);
            expect(timeoutProcessor.process).not.toHaveBeenCalled();
            expect(resultProcessor.process).toHaveBeenCalledWith('error response', context);
        });

        it('should follow the timeout when the handler returns after the abort', async () => {
            planGenerator.plan.mockResolvedValue(plan({ timeout: new TimeoutDefinition(10) }));
            timeoutProcessor.process.mockImplementation(async () => {
                await new Promise((resolve) => setTimeout(resolve, 20));
            });
            handlerInvoker.invoke.mockImplementationOnce(
                async (_step, ctx) =>
                    await new Promise((resolve) => {
                        ctx.signal.addEventListener('abort', () => resolve('late result'));
                    })
            );

            await engine.execute(context);

            expect(resultProcessor.process).toHaveBeenCalledWith(undefined, context);
        });

        it('should abort the signal when the signal of the transport is aborted', async () => {
            const transport = new AbortController();
            context.signal = transport.signal;
            planGenerator.plan.mockResolvedValue(plan());
            handlerInvoker.invoke.mockImplementationOnce(async (_step, ctx) => {
                transport.abort(new ClientDisconnectedError());
                return ctx.signal.reason;
            });

            await engine.execute(context);

            expect(context.signal).not.toBe(transport.signal);
            expect(context.signal.reason).toBeInstanceOf(ClientDisconnectedError);
        });

        it('should start aborted when the signal of the transport is already aborted', async () => {
            const transport = new AbortController();
            transport.abort('cancelled');
            context.signal = transport.signal;
            planGenerator.plan.mockResolvedValue(plan());
            handlerInvoker.invoke.mockResolvedValue('result');

            await engine.execute(context);

            expect(context.signal.aborted).toBe(true);
            expect(context.signal.reason).toBe('cancelled');
        });

        it('should not run any step nor the handler when the signal is already aborted', async () => {
            const after = {};
            context.signal = AbortSignal.abort(new ClientDisconnectedError());
            planGenerator.plan.mockResolvedValue(plan({ before: [{}], catch: [{ acceptedErrors: [Error] }], after: [after] }));
            handlerInvoker.invoke.mockImplementation(async (_step, _context, signal) => signal?.throwIfAborted());

            const result = await engine.execute(context);

            expect(result.outcome).toBe('aborted');
            expect(handlerInvoker.invoke).toHaveBeenCalledTimes(2);
            expect(handlerInvoker.invoke).toHaveBeenLastCalledWith(after, context);
        });

        it('should not reach the cache when the signal is aborted in the last before step', async () => {
            const transport = new AbortController();
            context.signal = transport.signal;
            planGenerator.plan.mockResolvedValue(plan({ before: [{}], cache: new CacheDefinition(1_000) }));
            handlerInvoker.invoke.mockImplementationOnce(async () => transport.abort(new ClientDisconnectedError()));

            await engine.execute(context);

            expect(cacheProcessor.process).not.toHaveBeenCalled();
        });

        it('should remove the listener of the signal of the transport when the execution ends', async () => {
            const transport = new AbortController();
            const removeSpy = jest.spyOn(transport.signal, 'removeEventListener');
            context.signal = transport.signal;
            planGenerator.plan.mockResolvedValue(plan());
            handlerInvoker.invoke.mockResolvedValue('result');

            await engine.execute(context);
            transport.abort();

            expect(removeSpy).toHaveBeenCalledWith('abort', expect.any(Function));
            expect(context.signal.aborted).toBe(false);
        });

        it('should skip the catch steps when the client disconnected and the handler failed because of the abort', async () => {
            const transport = new AbortController();
            context.signal = transport.signal;
            const after = {};
            planGenerator.plan.mockResolvedValue(plan({ catch: [{ acceptedErrors: [Error] }], after: [after] }));
            handlerInvoker.invoke.mockImplementationOnce(async (_step, ctx) => {
                const pending = abortable(ctx.signal);
                transport.abort(new ClientDisconnectedError());
                return await pending;
            });

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenCalledTimes(2);
            expect(handlerInvoker.invoke).toHaveBeenLastCalledWith(after, context);
            expect(resultProcessor.process).toHaveBeenCalledWith(undefined, context);
        });

        it('should skip the catch steps when the handler throws the reason of the abort', async () => {
            const transport = new AbortController();
            context.signal = transport.signal;
            planGenerator.plan.mockResolvedValue(plan({ catch: [{ acceptedErrors: [Error] }] }));
            handlerInvoker.invoke.mockImplementationOnce(async (_step, ctx) => {
                transport.abort(new ClientDisconnectedError());
                ctx.signal.throwIfAborted();
            });

            await engine.execute(context);

            expect(handlerInvoker.invoke).toHaveBeenCalledTimes(1);
            expect(resultProcessor.process).toHaveBeenCalledWith(undefined, context);
        });

        it('should handle other errors as usual after the client disconnected', async () => {
            const transport = new AbortController();
            context.signal = transport.signal;
            const error = new Error('other');
            planGenerator.plan.mockResolvedValue(plan({ catch: [{ acceptedErrors: [Error] }] }));
            handlerInvoker.invoke
                .mockImplementationOnce(async () => {
                    transport.abort(new ClientDisconnectedError());
                    throw error;
                })
                .mockResolvedValueOnce('error response');

            await engine.execute(context);

            expect(resultProcessor.process).toHaveBeenCalledWith('error response', context);
        });

        it('should handle the errors as usual when the signal is not aborted', async () => {
            const error = Object.assign(new Error('aborted elsewhere'), { name: 'AbortError' });
            planGenerator.plan.mockResolvedValue(plan({ catch: [{ acceptedErrors: [Error] }] }));
            handlerInvoker.invoke.mockRejectedValueOnce(error).mockResolvedValueOnce('error response');

            await engine.execute(context);

            expect(resultProcessor.process).toHaveBeenCalledWith('error response', context);
        });
    });

    describe('result', () => {
        const plan = (overrides: Record<string, unknown> = {}) => ({ before: [], handler: {}, catch: [], after: [], ...overrides }) as any;

        it('should resolve with success when the handler returns a result', async () => {
            planGenerator.plan.mockResolvedValue(plan());
            handlerInvoker.invoke.mockResolvedValue('result');

            await expect(engine.execute(context)).resolves.toEqual({ outcome: 'success', error: undefined, cacheHit: false });
        });

        it('should resolve with error when a catch step handled the error', async () => {
            const error = new Error('failed');
            planGenerator.plan.mockResolvedValue(plan({ catch: [{ acceptedErrors: [Error] }] }));
            handlerInvoker.invoke.mockRejectedValueOnce(error).mockResolvedValueOnce('handled');

            await expect(engine.execute(context)).resolves.toEqual({ outcome: 'error', error, cacheHit: false });
            expect(resultProcessor.process).toHaveBeenCalledWith('handled', context);
        });

        it('should resolve with timeout and the ExecutionTimeoutError when the timeout resolver answered', async () => {
            planGenerator.plan.mockResolvedValue(plan({ timeout: new TimeoutDefinition(5) }));
            handlerInvoker.invoke.mockImplementation(() => new Promise(() => undefined));

            const result = await engine.execute(context);

            expect(result.outcome).toBe('timeout');
            expect(result.error).toBeInstanceOf(ExecutionTimeoutError);
            expect(result.cacheHit).toBe(false);
        });

        it('should resolve with timeout and the error handled by the filters when there is no timeout resolver', async () => {
            const timeoutError = new ExecutionTimeoutError(5, 'http');
            planGenerator.plan.mockResolvedValue(plan({ timeout: new TimeoutDefinition(5), catch: [{ acceptedErrors: [Error] }] }));
            timeoutProcessor.process.mockRejectedValue(timeoutError);
            handlerInvoker.invoke.mockImplementationOnce(() => new Promise(() => undefined)).mockResolvedValueOnce('timeout response');

            await expect(engine.execute(context)).resolves.toEqual({ outcome: 'timeout', error: timeoutError, cacheHit: false });
        });

        it('should resolve with aborted when the client disconnected and the handler failed because of the abort', async () => {
            const transport = new AbortController();
            context.signal = transport.signal;
            planGenerator.plan.mockResolvedValue(plan());
            handlerInvoker.invoke.mockImplementationOnce(async (_step, ctx) => {
                transport.abort(new ClientDisconnectedError());
                ctx.signal.throwIfAborted();
            });

            const result = await engine.execute(context);

            expect(result.outcome).toBe('aborted');
            expect(result.error).toBeInstanceOf(ClientDisconnectedError);
        });

        it('should report a cache hit when the cache processor answers without invoking the handler', async () => {
            planGenerator.plan.mockResolvedValue(plan({ cache: new CacheDefinition(1_000) }));
            cacheProcessor.process.mockResolvedValue('cached');

            await expect(engine.execute(context)).resolves.toEqual({ outcome: 'success', error: undefined, cacheHit: true });
        });

        it('should not report a cache hit when the cache processor invokes the handler', async () => {
            planGenerator.plan.mockResolvedValue(plan({ cache: new CacheDefinition(1_000) }));
            handlerInvoker.invoke.mockResolvedValue('fresh');
            cacheProcessor.process.mockImplementation(async (_definition, _context, invoke) => await invoke());

            await expect(engine.execute(context)).resolves.toEqual({ outcome: 'success', error: undefined, cacheHit: false });
        });

        it('should not report a cache hit when a before step fails before the cache', async () => {
            const error = new Error('Forbidden');
            planGenerator.plan.mockResolvedValue(plan({ before: [{}], cache: new CacheDefinition(1_000) }));
            handlerInvoker.invoke.mockRejectedValue(error);

            await expect(engine.execute(context)).resolves.toEqual({ outcome: 'error', error, cacheHit: false });
        });
    });

    describe('instrumentation', () => {
        const plan = (overrides: Record<string, unknown> = {}) => ({ before: [], handler: {}, catch: [], after: [], ...overrides }) as any;

        afterEach(() => {
            ExecutionEngine.registerInstrumentation(undefined);
        });

        it('should run the execution through the registered instrumentation and give it the result', async () => {
            const events: string[] = [];
            const results: unknown[] = [];
            ExecutionEngine.registerInstrumentation({
                wrap: async (ctx, next) => {
                    events.push(`start ${String(ctx.propertyKey)}`);
                    results.push(await next());
                    events.push('end');
                }
            });
            planGenerator.plan.mockResolvedValue(plan());
            handlerInvoker.invoke.mockImplementation(async () => {
                events.push('handler');
                return 'result';
            });

            const result = await engine.execute(context);

            expect(events).toEqual(['start execute', 'handler', 'end']);
            expect(results).toEqual([result]);
            expect(result).toEqual({ outcome: 'success', error: undefined, cacheHit: false });
        });

        it('should give the instrumentation the signal of the execution', async () => {
            let signal: AbortSignal | undefined;
            ExecutionEngine.registerInstrumentation({
                wrap: async (ctx, next) => {
                    signal = ctx.signal;
                    await next();
                }
            });
            planGenerator.plan.mockResolvedValue(plan());

            await engine.execute(context);

            expect(signal).toBe(context.signal);
        });

        it('should reject next and the execution when the execution fails outside the handler', async () => {
            const error = new Error('send failed');
            let received: unknown;
            ExecutionEngine.registerInstrumentation({
                wrap: async (_ctx, next) => {
                    await next().catch((reason) => {
                        received = reason;
                    });
                }
            });
            planGenerator.plan.mockResolvedValue(plan());
            resultProcessor.process.mockRejectedValue(error);

            await expect(engine.execute(context)).rejects.toBe(error);
            expect(received).toBe(error);
        });

        it('should stop using the instrumentation when it is removed', async () => {
            const wrap = jest.fn(async (_ctx, next) => {
                await next();
            });
            ExecutionEngine.registerInstrumentation({ wrap });
            ExecutionEngine.registerInstrumentation(undefined);
            planGenerator.plan.mockResolvedValue(plan());

            await engine.execute(context);

            expect(wrap).not.toHaveBeenCalled();
            expect(resultProcessor.process).toHaveBeenCalledTimes(1);
        });
    });
});
