/** The information of the application in the AsyncAPI document. */
export interface AsyncApiInfo {
    /** The title of the application. */
    title: string;
    /** The version of the API. */
    version: string;
    /** A description of the API, with CommonMark. */
    description?: string;
}

/** A server where the application accepts connections. */
export interface AsyncApiServer {
    /** The host and port, such as `localhost:3000` or `api.example.com`. */
    host: string;
    /** The protocol: `ws` or `wss` for the standard WebSocket protocol. */
    protocol: string;
    /** The path of the WebSocket server, such as `/ws`. */
    pathname?: string;
    /** A description of the server. */
    description?: string;
}
