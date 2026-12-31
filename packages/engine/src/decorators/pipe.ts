import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { PipeMetadata } from '../metadata/pipe-metadata';
import { PipeStepConfig, PipeScope, PipeStep } from '../pipe';
import { ClassType } from '@axisparkjs/common';

/**
 * A decorator for defining pipes in the dependency injection system.
 * @param steps The steps to include in the pipe.
 * @returns A pipe decorator.
 */
export function Pipe(
    ...steps: (ClassType<PipeStep> | { pipeStep: ClassType<PipeStep>; PipeStepConfig: PipeStepConfig })[]
): ClassDecorator & MethodDecorator & ParameterDecorator {
    return (...args: any[]) => {
        const [target, propertyKey, third] = args;

        // Class
        if (args.length === 1) {
            Metadata.append<PipeMetadata>(MetadataKeys.PIPE, { target: Metadata.normalizeTarget(target), pipeScope: PipeScope.Class, steps }, target);
            return;
        }

        const metadata: PipeMetadata =
            typeof third === 'number'
                ? { target: Metadata.normalizeTarget(target), propertyKey, parameterIndex: third, pipeScope: PipeScope.Parameter, steps }
                : { target: Metadata.normalizeTarget(target), propertyKey, pipeScope: PipeScope.Method, steps };

        // The pipes of a method that overrides another one replace the inherited ones of the same scope.
        Metadata.append(MetadataKeys.PIPE, metadata, target, propertyKey, (inherited) => inherited.pipeScope === metadata.pipeScope);
    };
}
