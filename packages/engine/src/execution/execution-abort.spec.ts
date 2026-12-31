import { setTimeout as sleep } from 'node:timers/promises';
import { ClassType } from '@axisparkjs/common';
import { Container, Injectable, Injector } from '@axisparkjs/di';
import { Logger } from '@axisparkjs/logger';
import { After, Before, Check, Guard, Handle, Interceptor, Middleware, Parameter, Pipe, Timeout, Use } from '../decorators';
import { ParameterGenerator } from '../parameter';
import { PipeStep } from '../pipe';
import { ClientDisconnectedError } from './client-disconnected-error';
import { ExecutionContext } from './execution-context';
import { ExecutionEngine } from './execution-engine';
import { ExecutionTransport } from './execution-transport';

const calls: string[] = [];
const slow = async (name: string) => {
    calls.push(name);
    await sleep(40);
};

@Middleware({ global: false })
class SlowMiddleware {
    @Handle()
    async handle() {
        await slow('middleware');
    }
}

@Guard({ global: false })
class SlowGuard {
    @Check()
    async check() {
        await slow('guard');
    }
}

@Guard({ global: false })
class NextGuard {
    @Check()
    check() {
        calls.push('next guard');
    }
}

@Interceptor({ global: false })
class SlowInterceptor {
    @Before()
    async before() {
        await slow('interceptor');
    }

    @After()
    after() {
        calls.push('after');
    }
}

@Injectable()
class SlowPipe implements PipeStep {
    async execute() {
        await slow('pipe');
    }
}

@Injectable()
class Orders {
    @Timeout(10)
    @Use(SlowMiddleware, NextGuard)
    middleware() {
        calls.push('handler');
    }

    @Timeout(10)
    @Use(SlowGuard, NextGuard)
    guard() {
        calls.push('handler');
    }

    @Timeout(10)
    @Use(SlowInterceptor)
    interceptor() {
        calls.push('handler');
    }

    @Timeout(10)
    pipe(@Parameter('body') @Pipe(SlowPipe) _body: unknown) {
        calls.push('handler');
    }

    @Use(SlowGuard, NextGuard)
    disconnected() {
        calls.push('handler');
    }

    @Timeout(10)
    async running() {
        await slow('handler');
        calls.push('handler ended');
    }
}

describe('Aborted executions', () => {
    let engine: ExecutionEngine;

    const execute = async (propertyKey: keyof Orders, signal?: AbortSignal) => {
        const context = { target: Orders as ClassType, propertyKey, transport: ExecutionTransport.All, signal } as ExecutionContext;
        const result = await engine.execute(context);
        // The slow step ends after the execution: wait for it to check that nothing else runs.
        await sleep(60);
        return result;
    };

    beforeEach(async () => {
        calls.length = 0;
        ParameterGenerator.registerParameter('body', { resolve: () => 'body' });

        const container = new Container();
        const logger = { child: () => logger, debug: jest.fn(), warn: jest.fn() } as unknown as Logger;
        container.bind({ token: Logger, useValue: logger });
        container.bind({ token: Injector, useValue: new Injector(container) });
        container.init();
        engine = await container.resolve(ExecutionEngine);
    });

    it.each([
        ['middleware', ['middleware']],
        ['guard', ['guard']],
        ['interceptor', ['interceptor', 'after']],
        ['pipe', ['pipe']]
    ] as const)('does not run the next steps nor the handler after a timeout in a %s', async (propertyKey, expected) => {
        const result = await execute(propertyKey);

        expect(result.outcome).toBe('timeout');
        expect(calls).toEqual(expected);
    });

    it('does not run the next steps nor the handler after the client disconnects', async () => {
        const transport = new AbortController();
        setTimeout(() => transport.abort(new ClientDisconnectedError()), 10);

        const result = await execute('disconnected', transport.signal);

        expect(result.outcome).toBe('aborted');
        expect(calls).toEqual(['guard']);
    });

    it('does not stop a handler that is already running', async () => {
        const result = await execute('running');

        expect(result.outcome).toBe('timeout');
        expect(calls).toEqual(['handler', 'handler ended']);
    });
});
