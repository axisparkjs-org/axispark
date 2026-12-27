/**
 * The request that carries a GraphQL operation: an HTTP request for queries and mutations, or the WebSocket handshake for subscriptions.
 */
export interface GraphQLOperationRequest {
    /** The headers of the HTTP request or of the WebSocket handshake, with their names in lower case. */
    headers: Readonly<Record<string, string | string[] | undefined>>;
    /** The address of the client, resolved with the `trustProxy` option. */
    remoteAddress: string | undefined;
    /** The connection parameters sent by a WebSocket client in its `connection_init` message. Only set for subscriptions. */
    connectionParams?: Readonly<Record<string, unknown>>;
}
