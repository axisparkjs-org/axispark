import { InjectionToken } from '@axisparkjs/di';

/** Injection token for the options of the AsyncAPI plugin. */
export const ASYNCAPI_OPTIONS = new InjectionToken('ASYNCAPI_OPTIONS');
/** Injection token for the generated AsyncAPI document, an `AsyncApiDocumentDefinition`, bound when the plugin is registered. */
export const ASYNCAPI_DOCUMENT = new InjectionToken('ASYNCAPI_DOCUMENT');
/** Injection token for the AsyncAPI logger. */
export const ASYNCAPI_LOGGER = new InjectionToken('ASYNCAPI_LOGGER');
