import { InjectionToken } from '@axisparkjs/di';

/** Injection token for the OpenAPI options. */
export const OPENAPI_OPTIONS = new InjectionToken('OPENAPI_OPTIONS');
/** Injection token for the generated OpenAPI document, an `OpenApiDocumentDefinition`, bound when the plugin is registered. */
export const OPENAPI_DOCUMENT = new InjectionToken('OPENAPI_DOCUMENT');
/** Injection token for the OpenAPI logger. */
export const OPENAPI_LOGGER = new InjectionToken('OPENAPI_LOGGER');
