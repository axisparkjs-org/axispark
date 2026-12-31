import { Inject } from '@axisparkjs/di';
import { Catch, Context, ExecutionTimeoutError, ExecutionTransport, Filter, FilteredError, PipeStepError, StepPriority } from '@axisparkjs/engine';
import { Logger } from '@axisparkjs/logger';
import { MCP_LOGGER, MCP_OPTIONS } from '../../di/tokens';
import { McpPluginOptions } from '../../plugin/mcp-plugin-options';
import { McpContext } from '../../types';
import { McpError, McpErrorCode } from '../errors';
import { McpResults } from '../results';

/** The message of the errors that are masked. */
const MASKED_MESSAGE = 'Internal server error';

/** The names of the errors of `@axisparkjs/security`, whose messages are written for the clients. */
const SECURITY_ERRORS = new Set(['AuthenticationError', 'AuthorizationError']);

/**
 * A global filter for returning the errors of the MCP handlers to the clients. Validation and parsing errors of the pipes are returned as invalid params.
 */
@Filter({ global: true, transport: ExecutionTransport.Mcp, priority: StepPriority.Base })
export class McpReturnErrorFilter {
    constructor(
        @Inject(MCP_LOGGER) private readonly logger: Logger,
        @Inject(MCP_OPTIONS) private readonly options: McpPluginOptions
    ) {}

    /**
     * Handles errors by returning them as MCP error results. The errors created on purpose keep their message: `McpError`, the errors of the
     * pipes, the security and the timeouts, and the errors with an HTTP `status` of the client (4xx). Any other error is logged with its
     * stack, and its message is replaced by `Internal server error` while `maskErrors` is enabled.
     * @param error The error to handle.
     * @param context The MCP context of the request.
     * @returns An ErrorMcpResult.
     */
    @Catch(Error)
    public async error(@FilteredError() error: Error, @Context() context: McpContext) {
        if (error instanceof McpError) return McpResults.Error(error);

        const { capability, name } = context.request;
        let message = error.message;
        if (!this.isIntentional(error)) {
            await this.logger.error(`Unexpected error handling MCP ${capability} '${name}'`, error);
            if (this.options.maskErrors !== false) message = MASKED_MESSAGE;
        }
        const code = error instanceof PipeStepError ? McpErrorCode.InvalidParams : McpErrorCode.InternalError;
        return McpResults.Error(new McpError(message, code, { cause: error, data: { capability, name } }));
    }

    private isIntentional(error: Error): boolean {
        if (error instanceof PipeStepError || error instanceof ExecutionTimeoutError || SECURITY_ERRORS.has(error.name)) return true;
        const status = (error as { status?: unknown }).status;
        return typeof status === 'number' && status >= 400 && status < 500;
    }
}
