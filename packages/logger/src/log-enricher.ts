import { LogMetadata } from './log-data';

/**
 * Returns metadata added to every log entry, such as the `trace_id` and `span_id` of the active trace. It runs synchronously when the entry
 * is built, at the start of `Logger.log()`, so it reads the context of the code that logs. Register it with `Logger.registerEnricher()`.
 * The values of the enricher never override the metadata of the logger or of the call.
 */
export type LogEnricher = () => LogMetadata | undefined;
