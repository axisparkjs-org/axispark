import { LogResponseError } from './log-response-error';

const DEFAULT_TIMEOUT = 5000;

/** The endpoint that receives the entries. */
export interface LogSenderOptions {
    url: string;
    /** The maximum time, in milliseconds, to wait for the endpoint. Defaults to 5000. */
    timeout?: number;
    headers?: Record<string, string>;
}

/**
 * Sends the entries of the HTTP transports with POST requests.
 */
export class LogSender {
    constructor(private readonly options: LogSenderOptions) {}

    /**
     * Sends a JSON body.
     * @param body The serialized body.
     * @throws {LogResponseError} When the response does not have a 2xx status.
     */
    public async send(body: string): Promise<void> {
        const response = await fetch(this.options.url, {
            method: 'POST',
            signal: AbortSignal.timeout(this.options.timeout ?? DEFAULT_TIMEOUT),
            headers: { 'Content-Type': 'application/json', ...this.options.headers },
            body
        });

        // The body is read so the connection can be reused. The status is already known, so an error while reading it is not a failure.
        await response.arrayBuffer().catch(() => undefined);
        if (!response.ok) throw new LogResponseError(response.status);
    }
}
