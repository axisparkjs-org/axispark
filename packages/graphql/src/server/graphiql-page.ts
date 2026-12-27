/** The CDN of the GraphiQL page. */
const CDN = 'https://unpkg.com';

/**
 * The GraphiQL page served by the GraphQL plugin when `graphiql` is enabled. Its scripts are loaded from a CDN.
 */
export class GraphiQLPage {
    /**
     * @param endpoint The path of the GraphQL endpoint.
     * @param subscriptionEndpoint The path of the WebSocket endpoint of the subscriptions, if they are served.
     */
    constructor(
        private readonly endpoint: string,
        private readonly subscriptionEndpoint?: string
    ) {}

    /**
     * The HTML of the page.
     */
    public get html(): string {
        const subscriptionUrl = this.subscriptionEndpoint
            ? `(location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + ${JSON.stringify(this.subscriptionEndpoint)}`
            : 'undefined';
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>GraphiQL</title>
    <style>body { margin: 0; height: 100vh; } #graphiql { height: 100vh; }</style>
    <link rel="stylesheet" href="${CDN}/graphiql@3/graphiql.min.css" />
</head>
<body>
    <div id="graphiql">Loading...</div>
    <script crossorigin src="${CDN}/react@18/umd/react.production.min.js"></script>
    <script crossorigin src="${CDN}/react-dom@18/umd/react-dom.production.min.js"></script>
    <script crossorigin src="${CDN}/graphiql@3/graphiql.min.js"></script>
    <script>
        const fetcher = GraphiQL.createFetcher({ url: ${JSON.stringify(this.endpoint)}, subscriptionUrl: ${subscriptionUrl} });
        ReactDOM.createRoot(document.getElementById('graphiql')).render(React.createElement(GraphiQL, { fetcher }));
    </script>
</body>
</html>`;
    }
}
