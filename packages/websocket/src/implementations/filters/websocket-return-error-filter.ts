import { Inject } from '@axisparkjs/di';
import {
    FilteredError as ErrorParam,
    Filter,
    Catch,
    Context,
    ExecutionTimeoutError,
    ExecutionTransport,
    PipeStepError,
    StepPriority
} from '@axisparkjs/engine';
import { Logger } from '@axisparkjs/logger';
import { WEBSOCKET_LOGGER, WEBSOCKET_OPTIONS } from '../../di/tokens';
import { WebSocketPluginOptions } from '../../plugin/websocket-plugin-options';
import { WebSocketContext } from '../../types';
import { WebSocketError, WebSocketRequestTimeoutError } from '../errors';
import { WebSocketResults } from '../results';

/** The message of the errors that are masked. */
const MASKED_MESSAGE = 'Internal server error';

/** The names of the errors of `@axisparkjs/security`, whose messages are written for the clients. */
const SECURITY_ERRORS = new Set(['AuthenticationError', 'AuthorizationError']);

/**
 * A global filter for returning errors as WebSocket responses through the acknowledgement.
 */
@Filter({ global: true, transport: ExecutionTransport.WebSocket, priority: StepPriority.Base })
export class WebSocketReturnErrorFilter {
    constructor(
        @Inject(WEBSOCKET_LOGGER) private readonly logger: Logger,
        @Inject(WEBSOCKET_OPTIONS) private readonly options: WebSocketPluginOptions
    ) {}

    /**
     * Handles errors by returning them as WebSocket responses. The errors created on purpose keep their message: `WebSocketError`, the
     * errors of the pipes, the security and the timeouts, and the errors with an HTTP `status` of the client (4xx). Any other error is
     * logged with its stack, and its message is replaced by `Internal server error` while `maskErrors` is enabled.
     * @param error The error to handle.
     * @param context The WebSocket context of the event.
     * @returns A promise resolving to an ErrorWebSocketResult.
     */
    @Catch(Error)
    public async error(@ErrorParam() error: Error, @Context() context: WebSocketContext) {
        const description = `Event '${context.message?.event}'`;
        if (error instanceof WebSocketRequestTimeoutError && !error.options?.description) {
            return WebSocketResults.Error(new WebSocketRequestTimeoutError(error.response, { ...error.options, description }));
        }
        if (error instanceof WebSocketError) return WebSocketResults.Error(error);

        let message = error.message;
        if (!this.isIntentional(error)) {
            await this.logger.error(`Unexpected error handling the WebSocket event '${context.message?.event}'`, error);
            if (this.options.maskErrors !== false) message = MASKED_MESSAGE;
        }
        return WebSocketResults.Error(new WebSocketError(message, 1, { cause: error.stack, description }));
    }

    private isIntentional(error: Error): boolean {
        if (error instanceof PipeStepError || error instanceof ExecutionTimeoutError || SECURITY_ERRORS.has(error.name)) return true;
        const status = (error as { status?: unknown }).status;
        return typeof status === 'number' && status >= 400 && status < 500;
    }
}
