import { MetadataKey } from './metadata-key';

/**
 * An object containing various metadata keys used throughout the application.
 */
export const MetadataKeys = {
    /* Common */
    DESIGN_PARAM_TYPES: new MetadataKey('design:paramtypes'),
    DESIGN_RETURN_TYPE: new MetadataKey('design:returntype'),
    DESIGN_TYPE: new MetadataKey('design:type'),

    /* Di */
    CONSTRUCTABLE: new MetadataKey('constructable'),
    INJECTABLE: new MetadataKey('injectable'),
    INJECTABLE_TOKEN: new MetadataKey('injectable-token'),
    INJECTABLE_SCOPE: new MetadataKey('injectable-scope'),
    INJECT: new MetadataKey('inject'),

    /* Core */
    PLUGIN: new MetadataKey('plugin'),
    HEALTH_CHECK: new MetadataKey('health-check'),

    /* Engine */
    PARAMETER: new MetadataKey('parameter'),
    PIPE: new MetadataKey('pipe'),
    USE: new MetadataKey('use'),
    STEP_TARGET: new MetadataKey('step-target'),
    STEP_METHOD: new MetadataKey('step-method'),
    TIMEOUT: new MetadataKey('timeout'),
    CACHE: new MetadataKey('cache'),

    /* Http */
    CONTROLLER: new MetadataKey('controller'),
    ROUTE: new MetadataKey('route'),
    HTTP_CODE: new MetadataKey('http-code'),
    RATE_LIMIT: new MetadataKey('rate-limit'),
    CACHE_VARY: new MetadataKey('cache-vary'),
    FILE_UPLOAD: new MetadataKey('file-upload'),

    /* Schemas */
    NESTED_SCHEMA: new MetadataKey('nested-schema'),

    /* Schedule */
    SCHEDULER: new MetadataKey('scheduler'),
    JOB: new MetadataKey('job'),

    /* OpenApi */
    OPENAPI_RESPONSE: new MetadataKey('openapi-response'),
    OPENAPI_SCHEMA: new MetadataKey('openapi-schema'),
    OPENAPI_PROPERTY: new MetadataKey('openapi-property'),
    OPENAPI_OPERATION: new MetadataKey('openapi-operation'),
    OPENAPI_TAGS: new MetadataKey('openapi-tags'),
    OPENAPI_EXCLUDE: new MetadataKey('openapi-exclude'),
    OPENAPI_PARAMETER: new MetadataKey('openapi-parameter'),
    OPENAPI_BODY: new MetadataKey('openapi-body'),
    OPENAPI_SECURITY: new MetadataKey('openapi-security'),

    /* WebSockets */
    WEBSOCKET: new MetadataKey('websocket'),
    WEBSOCKET_EVENT: new MetadataKey('websocket-event'),

    /* Mcp */
    MCP_SERVER: new MetadataKey('mcp-server'),
    MCP_TOOL: new MetadataKey('mcp-tool'),
    MCP_RESOURCE: new MetadataKey('mcp-resource'),
    MCP_PROMPT: new MetadataKey('mcp-prompt'),

    /* Grpc */
    GRPC_SERVICE: new MetadataKey('grpc-service'),
    GRPC_METHOD: new MetadataKey('grpc-method'),

    /* GraphQL */
    GRAPHQL_RESOLVER: new MetadataKey('graphql-resolver'),
    GRAPHQL_FIELD: new MetadataKey('graphql-field'),

    /* Data */
    REPOSITORY: new MetadataKey('repository'),
    MIGRATION: new MetadataKey('migration'),

    /* Security */
    SECURED: new MetadataKey('secured')
} as const;
