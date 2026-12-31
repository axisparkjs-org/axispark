import { ClassType, Metadata, MetadataKeys } from '@axisparkjs/common';
import { ExecutionContext, ExecutionTransport } from '../execution';
import { ParameterMetadata, StepMethodMetadata } from '../metadata';
import { ParameterGenerator } from '../parameter';
import { PipeGenerator, PipeStep } from '../pipe';
import { StepGenerator } from '../step';
import { Parameter } from './parameter';
import { Pipe } from './pipe';
import { Before, Check } from './step-method';
import { Guard, Interceptor } from './step-target';
import { Use } from './use';

class FirstPipe implements PipeStep {
    transform = (value: unknown) => value;
}
class SecondPipe extends FirstPipe {}
class ThirdPipe extends FirstPipe {}

class Base {
    @Pipe(ThirdPipe)
    handle(@Parameter('body') @Pipe(FirstPipe) _body: unknown, @Parameter('query', 'page') _page?: unknown): void {}

    @Pipe(FirstPipe)
    keep(@Parameter('body') _body: unknown): void {}
}

class Child extends Base {
    override handle(@Parameter('query', 'size') @Pipe(SecondPipe) _size: unknown): void {}

    @Pipe(SecondPipe)
    override keep(_body: unknown): void {}
}

class OtherParameters extends Base {
    override handle(@Parameter('header') _header: unknown): void {}
}

class OnlyPipes extends Base {
    override handle(@Pipe(SecondPipe) _body: unknown, _page?: unknown): void {}
}

class NotOverridden extends Base {}

describe('Decorators on a subclass', () => {
    const parameters = (target: ClassType, propertyKey = 'handle') =>
        (Metadata.get<ParameterMetadata[]>(MetadataKeys.PARAMETER, target, propertyKey) ?? []).map((x) => `${x.parameterIndex}:${x.parameter}`).sort();
    const pipesOf = async (target: ClassType, propertyKey = 'handle') => {
        const handler = { target, propertyKey };
        ParameterGenerator.registerParameter('body', { resolve: () => undefined });
        ParameterGenerator.registerParameter('query', { resolve: () => undefined });
        ParameterGenerator.registerParameter('header', { resolve: () => undefined });
        const definitions = await new PipeGenerator().generate(new ParameterGenerator().generate(undefined, handler, false), handler);
        return definitions.map((x) => x.steps.map((step) => step.pipeStep));
    };

    it('do not change the metadata of the parent class or of its other subclasses', async () => {
        for (const target of [Base, NotOverridden]) {
            expect(parameters(target)).toEqual(['0:body', '1:query']);
            expect(await pipesOf(target)).toEqual([[ThirdPipe, FirstPipe], [ThirdPipe]]);
            expect(await pipesOf(target, 'keep')).toEqual([[FirstPipe]]);
        }
    });

    it('replace the parameters of the overridden method', () => {
        expect(parameters(Child)).toEqual(['0:query']);
    });

    it('replace the pipes of the same scope of the overridden method', async () => {
        expect(await pipesOf(Child)).toEqual([[ThirdPipe, SecondPipe]]);
        expect(await pipesOf(Child, 'keep')).toEqual([[SecondPipe]]);
        expect(await pipesOf(OnlyPipes)).toEqual([[ThirdPipe, SecondPipe], [ThirdPipe]]);
    });

    it('do not apply the inherited pipes to the parameters declared by the subclass', async () => {
        expect(await pipesOf(OtherParameters)).toEqual([[ThirdPipe]]);
    });

    describe('steps', () => {
        @Guard({ global: false })
        class BaseGuard {
            @Check()
            check(): void {}

            @Check()
            other(): void {}
        }

        @Guard({ global: false })
        @Interceptor({ global: false })
        class ChildGuard extends BaseGuard {
            @Check()
            override check(): void {}

            @Before()
            before(): void {}
        }

        class Handler {
            @Use(BaseGuard)
            base(): void {}

            @Use(ChildGuard)
            child(): void {}
        }

        const steps = (propertyKey: string) =>
            new StepGenerator()
                .generate({ target: Handler, propertyKey, transport: ExecutionTransport.Http } as ExecutionContext)
                .map((step) => `${step.target.name}.${String(step.propertyKey)}`)
                .sort();

        it('run each step once, on the subclass', () => {
            expect(steps('base')).toEqual(['BaseGuard.check', 'BaseGuard.other']);
            expect(steps('child')).toEqual(['ChildGuard.before', 'ChildGuard.check', 'ChildGuard.other']);
            expect(Metadata.get<StepMethodMetadata[]>(MetadataKeys.STEP_METHOD, BaseGuard)).toHaveLength(2);
        });
    });
});
