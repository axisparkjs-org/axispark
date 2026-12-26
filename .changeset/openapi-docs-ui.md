---
"@axisparkjs/cli": minor
"@axisparkjs/common": minor
"@axisparkjs/core": minor
"@axisparkjs/data": minor
"@axisparkjs/ddd": minor
"@axisparkjs/di": minor
"@axisparkjs/engine": minor
"@axisparkjs/http": minor
"@axisparkjs/http-express": minor
"@axisparkjs/http-fastify": minor
"@axisparkjs/kafka": minor
"@axisparkjs/logger": minor
"@axisparkjs/mcp": minor
"@axisparkjs/openapi": minor
"@axisparkjs/rabbitmq": minor
"@axisparkjs/redis": minor
"@axisparkjs/schedule": minor
"@axisparkjs/security": minor
"@axisparkjs/store": minor
"@axisparkjs/telemetry": minor
"@axisparkjs/test": minor
"@axisparkjs/websocket": minor
"@axisparkjs/websocket-socketio": minor
"@axisparkjs/websocket-ws": minor
---

**OpenAPI documentation UI.** The OpenAPI plugin serves a documentation page with the new `ui` option: `'swagger'` (Swagger UI), `'scalar'` or `'redoc'`, at `/docs` under the `basePath` and `docsUrl` (change it with `uiUrl`). The page loads the tool from a CDN, so no dependency is added; `uiOptions` is passed to the tool and `uiAssetsUrl` loads self-hosted assets instead. The startup log prints the URL of the page. The new `secured` option allows or rejects (`401`) each request to the documentation routes, and `enabled: false` serves nothing and skips the generation of the document, for example in production.
