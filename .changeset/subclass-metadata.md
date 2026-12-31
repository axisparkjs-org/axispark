---
"@axisparkjs/cli": patch
"@axisparkjs/common": patch
"@axisparkjs/core": patch
"@axisparkjs/data": patch
"@axisparkjs/ddd": patch
"@axisparkjs/di": patch
"@axisparkjs/engine": patch
"@axisparkjs/graphql": patch
"@axisparkjs/grpc": patch
"@axisparkjs/http": patch
"@axisparkjs/http-express": patch
"@axisparkjs/http-fastify": patch
"@axisparkjs/kafka": patch
"@axisparkjs/logger": patch
"@axisparkjs/mcp": patch
"@axisparkjs/openapi": patch
"@axisparkjs/rabbitmq": patch
"@axisparkjs/redis": patch
"@axisparkjs/schedule": patch
"@axisparkjs/security": patch
"@axisparkjs/store": patch
"@axisparkjs/telemetry": patch
"@axisparkjs/test": patch
"@axisparkjs/websocket": patch
"@axisparkjs/websocket-socketio": patch
"@axisparkjs/websocket-ws": patch
---

The decorators of a subclass no longer change the metadata of its parent class or of the other subclasses. A subclass inherits the decorated methods of its parent, which now run on the instance of the subclass, and the rules when it overrides one are defined: the method keeps the inherited decorators until it uses one of the same kind, which replaces the inherited one, and its decorated parameters replace all the inherited ones with their pipes. The `@Inject()` tokens of the parent only apply to its own constructor, not to the one declared by a subclass. A guard, middleware, interceptor or filter that extends another one of the same type no longer runs its steps twice. New `Metadata.append()` and `Metadata.hasOwn()` in `@axisparkjs/common`.
