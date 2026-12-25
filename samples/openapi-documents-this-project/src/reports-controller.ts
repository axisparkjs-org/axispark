import { Controller, Get } from '@axisparkjs/http';
import { OpenApiSecurity } from '@axisparkjs/openapi';
import { Secured } from '@axisparkjs/security';

/* The OpenAPI document reads the `@Secured()` metadata; register the SecurityPlugin to protect the routes at runtime. */
@Controller('reports')
@Secured({ policies: [] })
export class ReportsController {
    @Get()
    list() {
        return [];
    }

    @Get('export')
    @OpenApiSecurity([{ apiKey: [] }])
    export() {
        return '';
    }
}
