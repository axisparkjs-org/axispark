/**
 * Error thrown when the module manifest of an application is missing, is not valid or does not match the files of the application.
 */
export class InvalidManifestError extends Error {
    /**
     * Creates a new instance of the `InvalidManifestError` class.
     * @param manifestPath The path of the manifest.
     * @param reason The problem found in the manifest.
     * @param options The options of the error, such as its cause.
     */
    constructor(
        public readonly manifestPath: string,
        reason: string,
        options?: ErrorOptions
    ) {
        super(`Invalid module manifest "${manifestPath}": ${reason}. Run "axispark build" again to generate it.`, options);
        this.name = 'InvalidManifestError';
    }
}
