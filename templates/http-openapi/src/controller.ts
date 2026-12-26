import { Controller, Get } from '@axisparkjs/http';
import { OpenApiOperation, OpenApiResponse, OpenApiTags } from '@axisparkjs/openapi';
import { GreetingResponse } from './greeting-response';

@Controller('example')
@OpenApiTags('Example')
export class ExampleController {
    @Get()
    @OpenApiOperation({ summary: 'Get a greeting', description: 'Returns a greeting from the example API.' })
    @OpenApiResponse({ statusCode: 200, type: GreetingResponse, description: 'A greeting from the example API.' })
    get(): GreetingResponse {
        return { message: 'Hello, world!' };
    }
}
