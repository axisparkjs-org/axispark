/**
 * An OpenAPI Security Requirement Object: the names of the security schemes, from `securitySchemes`, with the scopes that the operation
 * needs (an empty array for the schemes without scopes). Every scheme of one requirement must be satisfied; a list of requirements means
 * that any of them is enough.
 *
 * @example
 * ```ts
 * const requirement: OpenApiSecurityRequirement = { oauth: ['read:reports'] };
 * ```
 */
export type OpenApiSecurityRequirement = Record<string, string[]>;

/** An OAuth flow of an `oauth2` security scheme. */
export interface OpenApiOAuthFlow {
    authorizationUrl?: string;
    tokenUrl?: string;
    refreshUrl?: string;
    /** The available scopes, with their descriptions. */
    scopes: Record<string, string>;
}

/**
 * An OpenAPI Security Scheme Object, written to `components.securitySchemes`.
 *
 * @example
 * ```ts
 * const bearer: OpenApiSecurityScheme = { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' };
 * const apiKey: OpenApiSecurityScheme = { type: 'apiKey', in: 'header', name: 'X-API-Key' };
 * ```
 */
export type OpenApiSecurityScheme =
    | { type: 'apiKey'; name: string; in: 'query' | 'header' | 'cookie'; description?: string }
    | { type: 'http'; scheme: string; bearerFormat?: string; description?: string }
    | { type: 'mutualTLS'; description?: string }
    | {
          type: 'oauth2';
          flows: {
              implicit?: OpenApiOAuthFlow;
              password?: OpenApiOAuthFlow;
              clientCredentials?: OpenApiOAuthFlow;
              authorizationCode?: OpenApiOAuthFlow;
          };
          description?: string;
      }
    | { type: 'openIdConnect'; openIdConnectUrl: string; description?: string };
