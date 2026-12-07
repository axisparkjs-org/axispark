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
"@axisparkjs/test": minor
"@axisparkjs/websocket": minor
"@axisparkjs/websocket-socketio": minor
---

**Build command and module manifest.** New `axispark build` command, which compiles the project and writes `axispark.manifest.json` in the output folder, with the list of its modules. A built application that has a manifest starts with the new `ManifestScanner`, which applies the `scanner.include` and `scanner.exclude` patterns to that list instead of walking the file system, so its cold starts are faster; without a manifest, the file system is scanned as before. The `AXISPARK_SCANNER` environment variable (`auto`, `file-system`, `manifest` or `null`) forces a scanner. New `ManifestGenerator`, `ManifestReader`, `ScannerFactory`, `ScannerManifest` and `MANIFEST_FILE_NAME` in `@axisparkjs/core`. The templates build with `axispark build`.
