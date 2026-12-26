# `@axisparkjs/openapi`

Generates an [OpenAPI](https://www.openapis.org/) document from the controllers of the AxiSpark.js HTTP plugin.

The complete guide is in the [OpenApi Plugin documentation](https://axisparkjs.com/docs/category/openapi-plugin).

## What the package does

- Builds the OpenAPI document from the registered routes and their parameters.
- Describes schemas and responses with `@OpenApiSchema()`, `@OpenApiProperty()` and `@OpenApiResponse()`.
- Writes the document to files (`outputFile` option, `writeToFile()`, or the `axispark openapi` command of `@axisparkjs/cli`), and changes it with `transformDocument`.
- Infers the responses from the return types, and supports enums, maps, formats, compositions (`oneOf`, `anyOf`, `allOf`, `discriminator`) and inheritance (`allOf` with a `$ref` to the parent schema).
- Describes the operations with `@OpenApiOperation()`, `@OpenApiTags()`, `@OpenApiExclude()`, `@OpenApiParam()`, `@OpenApiQuery()`, `@OpenApiHeader()`, `@OpenApiCookie()` and `@OpenApiBody()`.
- Documents what the framework metadata implies: `@HttpCode()`, rate limits (`429`), timeouts (`408`), `@CacheVary()`, uploaded files (`multipart/form-data`) and route versions.
- Documents the security schemes of the `securitySchemes` option and the security requirements of the routes protected with `@Secured()`, which `@OpenApiSecurity()` overrides.
- Serves the document as JSON (`openapi.json`) and YAML (`openapi.yaml`) under the HTTP plugin `basePath`.
- Serves a documentation page with Swagger UI, Scalar or Redoc (`ui` option), and protects or disables the documentation routes (`secured` and `enabled` options).

## Install and register

```bash
npm install @axisparkjs/openapi @axisparkjs/http @axisparkjs/http-express
```

```ts title="app.ts"
import { AxiSparkFactory } from '@axisparkjs/core';
import { HttpPlugin } from '@axisparkjs/http';
import { HttpPluginOptionsFactory } from '@axisparkjs/http-express';
import { OpenApiPlugin, OpenApiPluginOptionsFactory } from '@axisparkjs/openapi';

const app = AxiSparkFactory.create({ name: 'Example', basePath: __dirname });

app.use(OpenApiPlugin, OpenApiPluginOptionsFactory.create({ info: { title: 'Todo API', version: '1.0.0' } }));
app.use(HttpPlugin, HttpPluginOptionsFactory.create({ basePath: '/api' }));
```

```ts title="controller.ts"
import { Controller, Get } from '@axisparkjs/http';
import { OpenApiProperty, OpenApiResponse, OpenApiSchema } from '@axisparkjs/openapi';

@OpenApiSchema()
export class Todo {
    @OpenApiProperty()
    task: string;
}

@Controller('todos')
export class TodoController {
    @Get()
    @OpenApiResponse({ statusCode: 200, type: 'array', items: [{ type: Todo }], description: 'Returns a list of todos' })
    getTodos(): Todo[] {
        return [{ task: 'Write the docs' }];
    }
}
```

The document is available at `http://localhost:3000/api/openapi.json`. Add `ui: 'scalar'` to the options to browse it at `http://localhost:3000/api/docs`.
