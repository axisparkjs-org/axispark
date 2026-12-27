/**
 * The names of the attributes of the spans and the metrics recorded by the `TelemetryPlugin`. They follow the OpenTelemetry semantic
 * conventions where they exist (`http.*`, `rpc.*`, `graphql.*`, `error.type`).
 */
export const TelemetryAttributes = {
    TRANSPORT: 'axispark.transport',
    HANDLER: 'axispark.handler',
    OUTCOME: 'outcome',
    CACHE_HIT: 'axispark.cache.hit',
    HTTP_REQUEST_METHOD: 'http.request.method',
    HTTP_ROUTE: 'http.route',
    HTTP_RESPONSE_STATUS_CODE: 'http.response.status_code',
    WEBSOCKET_EVENT: 'axispark.websocket.event',
    MCP_CAPABILITY: 'axispark.mcp.capability',
    MCP_NAME: 'axispark.mcp.name',
    GRAPHQL_OPERATION_TYPE: 'graphql.operation.type',
    GRAPHQL_OPERATION_NAME: 'graphql.operation.name',
    GRAPHQL_FIELD: 'axispark.graphql.field',
    RPC_SYSTEM: 'rpc.system',
    RPC_SERVICE: 'rpc.service',
    RPC_METHOD: 'rpc.method',
    RPC_GRPC_STATUS_CODE: 'rpc.grpc.status_code',
    JOB_NAME: 'axispark.job.name',
    JOB_TYPE: 'axispark.job.type',
    JOB_EXCLUSIVE_MODE: 'axispark.job.exclusive_mode',
    JOB_SKIP_REASON: 'axispark.job.skip_reason',
    STORE_KIND: 'axispark.store.kind',
    STORE_OPERATION: 'axispark.store.operation',
    HEALTH_CHECK: 'axispark.health.check',
    ERROR_TYPE: 'error.type'
} as const;
