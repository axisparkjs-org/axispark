import { LogEntry } from '../log-entry';
import { LogTransport, LogTransportOptions } from '../log-transport';
import { LogSender } from './log-sender';

/**
 * Options for configuring a webhook log transport.
 */
export interface WebhookTransportOptions extends LogTransportOptions {
    /** The URL to which log entries will be sent via HTTP POST requests. */
    url: string;
    /** The maximum time, in milliseconds, to wait for the endpoint before the entry is dropped as a failure. Defaults to 5000. */
    timeout?: number;
}

/**
 * A log transport that sends the formatted entries to a webhook. A response without a 2xx status is a failure of the transport.
 */
export class WebhookTransport extends LogTransport {
    private readonly sender: LogSender;

    constructor(private readonly options: WebhookTransportOptions) {
        super(options);
        // Only these options: a webhook does not send custom headers.
        this.sender = new LogSender({ url: options.url, timeout: options.timeout });
    }

    async write(entry: LogEntry): Promise<void> {
        if (entry.level < this.options.minLevel) return;

        await this.sender.send(JSON.stringify({ content: this.options.formatter.format(entry) }));
    }
}
