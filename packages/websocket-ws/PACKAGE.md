# `@axisparkjs/websocket-ws`

Adapter of the standard WebSocket protocol for the AxiSpark.js WebSocket plugin, based on [`ws`](https://github.com/websockets/ws).

The complete guide is in the [WebSocket Plugin documentation](https://axisparkjs.com/docs/category/websocket-plugin).

## What the package does

- Runs the `@axisparkjs/websocket` handlers on a standard WebSocket server, so browsers, mobile apps and other services connect without the Socket.IO client.
- Provides `WsWebSocketPluginOptionsFactory`, which sets the `ws` adapter and the default plugin options.
- Starts its own server on the configured `port`, or shares the HTTP plugin server with `useHttpPluginServer: true`.
- Supports namespaces, rooms, acknowledgements and a heartbeat that closes the dead connections.

## Install and register

```bash
npm install @axisparkjs/websocket @axisparkjs/websocket-ws
```

```ts title="app.ts"
import { AxiSparkFactory } from '@axisparkjs/core';
import { WebSocketPlugin } from '@axisparkjs/websocket';
import { WsWebSocketPluginOptionsFactory } from '@axisparkjs/websocket-ws';

const app = AxiSparkFactory.create({ name: 'Example', basePath: __dirname });

app.use(
    WebSocketPlugin,
    WsWebSocketPluginOptionsFactory.create({
        path: '/ws',
        port: 3000
    })
);
```

Besides the common options of the plugin, it accepts:

| Option | Default | Description |
| --- | --- | --- |
| `maxPayload` | `1048576` | Maximum size of a message in bytes. |
| `heartbeatInterval` | `30000` | Milliseconds between the pings. Connections that do not answer are closed. `0` disables it. |
| `perMessageDeflate` | `false` | Whether to compress the messages. |

## Connect a client

The namespace is part of the path: `@WebSocket('/chat')` receives the connections to `<path>/chat`. The messages are JSON objects with the `event`, its `data` and an optional `id`:

```ts
const socket = new WebSocket('ws://localhost:3000/ws/chat');

socket.onopen = () => socket.send(JSON.stringify({ event: 'message', data: { text: 'Hello' }, id: 1 }));
socket.onmessage = ({ data }) => console.log(JSON.parse(data)); // { event: 'ack', id: 1, data: ... }
```

When the message has an `id`, the value returned by the handler, its error, or the value sent with `@WsAck()` is answered in an `ack` event with the same `id`. The messages that are not valid JSON or have no `event` are logged and ignored.

The rooms are kept in memory, so `broadcast` only reaches the connections of the same instance. It does not send the event to the connection that broadcasts it, as in the Socket.IO adapter.
