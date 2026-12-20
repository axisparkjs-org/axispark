/**
 * Runs a piece of work through the `wrap` method of an instrumentation hook, such as the `ExecutionInstrumentation` of the engine or the
 * `JobInstrumentation` of the scheduler. The hook receives a `next` function that runs the work, so it can run it inside its own context.
 *
 * The runner keeps the result of the work and its error, so the code that runs the work never depends on the instrumentation:
 * - When the work fails, its error is thrown, also when the instrumentation does not propagate it.
 * - When the instrumentation does not call `next`, the work runs after it, without instrumentation.
 * - `next` runs the work only once: calling it again returns the same promise.
 * - When the hook fails, its error is thrown.
 */
export class InstrumentationRunnerStatic {
    /**
     * Runs the work through the hook.
     * @param wrap Calls the `wrap` method of the hook with the `next` function.
     * @param work The work to run.
     * @returns The result of the work.
     */
    public async run<T>(wrap: (next: () => Promise<T>) => Promise<void>, work: () => Promise<T>): Promise<T> {
        let running: Promise<T> | undefined;
        const next = () => (running ??= work());

        try {
            await wrap(next);
        } catch (error) {
            // The error of the hook wins: the result of the work, if any, is not read.
            running?.catch(() => undefined);
            throw error;
        }
        return await (running ?? work());
    }
}

/**
 * The `InstrumentationRunnerStatic` instance used by the framework packages to run their work through their instrumentation hooks.
 */
export const InstrumentationRunner = new InstrumentationRunnerStatic();
