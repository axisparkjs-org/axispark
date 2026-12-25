# `@axisparkjs/asyncapi`

Generates an [AsyncAPI](https://www.asyncapi.com/) 3.0 document from the WebSocket handlers of AxiSpark.js.

The complete guide is in the [AsyncApi Plugin documentation](https://axisparkjs.com/docs/category/asyncapi-plugin).

## What the package does

- Builds a channel for each `@WebSocket()` namespace, and a `receive` operation for each `@WebSocketEvent()` handler (the `connection` event is skipped), with its acknowledgement as the reply.
- Describes the messages with `@AsyncApiMessage()` (payload, reply, summary), the messages that the application sends with `@AsyncApiSend()`, and the channels with `@AsyncApiChannel()`. Without `payload`, the class of the `@WsData()` parameter is used.
- Reuses the `@OpenApiSchema()` and `@OpenApiProperty()` decorators of `@axisparkjs/openapi` for the schemas, so the same classes describe HTTP bodies and messages.
- Serves the document as JSON (`asyncapi.json`) and YAML (`asyncapi.yaml`) when the HTTP plugin is registered, writes it to files with `outputFile`, and binds it to the `ASYNCAPI_DOCUMENT` token.

## Install and register

```bash
npm install @axisparkjs/asyncapi @axisparkjs/openapi @axisparkjs/websocket @axisparkjs/websocket-ws
```

```ts title="app.ts"
import { AsyncApiPlugin, AsyncApiPluginOptionsFactory } from '@axisparkjs/asyncapi';

app.use(HttpPlugin, HttpPluginOptionsFactory.create({ port: 3000, basePath: '/api' }));
app.use(WebSocketPlugin, WsWebSocketPluginOptionsFactory.create({ path: '/ws', useHttpPluginServer: true }));
app.use(
    AsyncApiPlugin,
    AsyncApiPluginOptionsFactory.create({
        info: { title: 'Chat', version: '1.0.0' },
        servers: { local: { host: 'localhost:3000', protocol: 'ws', pathname: '/ws' } }
    })
);
```

```ts title="chat.ts"
import { AsyncApiMessage, AsyncApiSend } from '@axisparkjs/asyncapi';
import { WebSocket, WebSocketEvent, WsData } from '@axisparkjs/websocket';

@WebSocket('/chat')
export class ChatWebSocket {
    @WebSocketEvent('chat:send')
    @AsyncApiMessage({ reply: ChatMessage, summary: 'Sends a message to the room' })
    @AsyncApiSend('chat:message', { payload: ChatMessage })
    onSend(@WsData() data: SendMessage): ChatMessage {}
}
```

The document is served in `/api/asyncapi.json` and `/api/asyncapi.yaml`.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `info` | | Title, version and description of the application. Required. |
| `servers` | `undefined` | The servers, by name: `host`, `protocol` (`ws`, `wss`), `pathname`. |
| `defaultContentType` | `application/json` | The content type of the messages. |
| `docsUrl` | `''` | The path of the documents, after the `basePath` of the HTTP plugin. |
| `jsonDocumentUrl` / `yamlDocumentUrl` | `asyncapi.json` / `asyncapi.yaml` | The paths of the documents. |
| `globalPrefix` | `true` | Serves the documents under the `basePath` of the HTTP plugin. |
| `exposeJson` / `exposeYaml` | `true` | Serves each document, when the HTTP plugin is registered. |
| `outputFile` | `undefined` | Writes the document to a file (`.yaml` or `.yml` for YAML) or to `{ json, yaml }`. |
