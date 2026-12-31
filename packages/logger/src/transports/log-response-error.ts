/**
 * An error thrown when the endpoint of a transport answers without a 2xx status, so the entry was not accepted. It does not have the URL nor
 * the headers of the request, because they can have credentials.
 */
export class LogResponseError extends Error {
    /**
     * Creates the error.
     * @param status The status code of the response.
     */
    constructor(public readonly status: number) {
        super(`The log endpoint answered with the status ${status}`);
        this.name = this.constructor.name;
    }
}
