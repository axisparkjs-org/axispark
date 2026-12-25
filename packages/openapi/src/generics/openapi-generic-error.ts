/** The error thrown when a generic wrapper uses a parameter that `OpenApiGenericOf` does not give. */
export class OpenApiGenericError extends Error {
    constructor(message: string) {
        super(message);
        this.name = this.constructor.name;
    }
}
