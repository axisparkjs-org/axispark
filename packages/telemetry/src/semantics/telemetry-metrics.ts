/** The names of the metrics recorded by the `TelemetryPlugin`. */
export const TelemetryMetrics = {
    /** Histogram (s) of the HTTP requests, from the host and version matching to the end of the response. */
    HTTP_SERVER_REQUEST_DURATION: 'http.server.request.duration',
    /** Histogram (s) of the executions of the handlers of every transport. */
    EXECUTION_DURATION: 'axispark.execution.duration',
    /** Counter of the requests rejected by the rate limits. */
    RATE_LIMIT_REJECTIONS: 'axispark.rate_limit.rejections',
    /** Counter of the requests of the cached handlers, by `outcome` (`hit` or `miss`). */
    CACHE_REQUESTS: 'axispark.cache.requests',
    /** Histogram (s) of the occurrences of the scheduled jobs. */
    JOB_DURATION: 'axispark.job.duration',
    /** Counter of the occurrences of the scheduled jobs, by `outcome`. */
    JOB_EXECUTIONS: 'axispark.job.executions',
    /** Counter of the jobs rescheduled because their executions were missed. */
    JOB_MISSED: 'axispark.job.missed',
    /** Counter of the `no-overlap` jobs that lost their lock while they ran. */
    JOB_LOCK_LOST: 'axispark.job.lock_lost',
    /** Histogram (s) of the operations of the stores instrumented with `StoreTelemetry.instrument()`. */
    STORE_OPERATION_DURATION: 'axispark.store.operation.duration',
    /** Gauge of the last result of each health check: `1` (up) or `0` (down). */
    HEALTH_STATUS: 'axispark.health.status'
} as const;
