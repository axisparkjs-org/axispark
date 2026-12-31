import { Inject } from '@axisparkjs/di';
import {
    FilteredError as ErrorParam,
    Filter,
    Catch,
    Context,
    ExecutionTransport,
    StepPriority,
    PipeStepParsingError,
    PipeStepValidationError
} from '@axisparkjs/engine';
import { Logger } from '@axisparkjs/logger';
import { HTTP_LOGGER, HTTP_OPTIONS } from '../../di/tokens';
import { HttpPluginOptions } from '../../plugin/http-plugin-options';
import { BadRequestError, HttpError, InternalServerError } from '../errors';
import { HttpContext } from '../../types';
import { ErrorHttpResult, HttpResults } from '../results';

/** The message of the errors that are masked. */
const MASKED_MESSAGE = 'Internal server error';

/** The names of the errors of `@axisparkjs/security`, whose messages are written for the clients. */
const SECURITY_ERRORS = new Set(['AuthenticationError', 'AuthorizationError']);

/**
 * A global filter for returning errors as HTTP responses.
 */
@Filter({ global: true, transport: ExecutionTransport.Http, priority: StepPriority.Base })
export class ReturnErrorFilter {
    constructor(
        @Inject(HTTP_LOGGER) private readonly logger: Logger,
        @Inject(HTTP_OPTIONS) private readonly options: HttpPluginOptions
    ) {}

    /**
     * Handles errors by returning them as HTTP responses. Pipe-step parsing and validation errors are returned as `400 Bad Request`, and
     * any other error that is not an `HttpError` as `500 Internal Server Error`. These unexpected errors are logged with their stack, unless
     * `logErrors` is disabled, and their message is replaced by `Internal server error` while `maskErrors` is enabled.
     * @param error The error to handle.
     * @param context The HTTP context of the request.
     * @returns A promise resolving to an ErrorHttpResult.
     */
    @Catch(Error)
    public async error(@ErrorParam() error: Error, @Context() context: HttpContext): Promise<ErrorHttpResult> {
        if (error instanceof HttpError) return HttpResults.Error(error);
        if (error instanceof PipeStepParsingError || error instanceof PipeStepValidationError) {
            return HttpResults.Error(new BadRequestError(error.message, { cause: error.name }));
        }
        if (SECURITY_ERRORS.has(error.name)) return HttpResults.Error(new InternalServerError(error.message));

        if (this.options.logErrors !== false) {
            await this.logger.error(`Unexpected error in ${context.target.name}.${String(context.propertyKey)}`, error);
        }
        return HttpResults.Error(new InternalServerError(this.options.maskErrors === false ? error.message : MASKED_MESSAGE));
    }
}
