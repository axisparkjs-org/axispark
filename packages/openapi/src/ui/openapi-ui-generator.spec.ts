import { OpenApiUiGenerator } from './openapi-ui-generator';

describe('OpenApiUiGenerator', () => {
    const generator = new OpenApiUiGenerator();

    it('should generate a Swagger UI page from the CDN', () => {
        const html = generator.generate({ ui: 'swagger', title: 'Todo API', documentUrl: '/api/openapi.json', uiOptions: { docExpansion: 'none' } });

        expect(html).toContain('<title>Todo API</title>');
        expect(html).toContain('href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css"');
        expect(html).toContain('src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"');
        expect(html).toContain('SwaggerUIBundle({"docExpansion":"none","url":"/api/openapi.json","dom_id":"#swagger-ui"})');
    });

    it('should generate a Scalar page', () => {
        const html = generator.generate({ ui: 'scalar', title: 'Todo API', documentUrl: '/openapi.json', uiOptions: { theme: 'moon' } });

        expect(html).toContain('src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1/dist/browser/standalone.js"');
        expect(html).toContain(`Scalar.createApiReference('#app', {"theme":"moon","url":"/openapi.json"})`);
    });

    it('should generate a Redoc page with self-hosted assets', () => {
        const html = generator.generate({ ui: 'redoc', title: 'Todo API', documentUrl: '/openapi.json', uiAssetsUrl: '/assets/redoc/' });

        expect(html).toContain('src="/assets/redoc/redoc.standalone.js"');
        expect(html).toContain(`Redoc.init("/openapi.json", {}, document.getElementById('redoc'))`);
    });

    it('should remove the trailing slashes of the assets URL in linear time', () => {
        const slashes = '/'.repeat(100_000);
        const start = performance.now();

        const html = generator.generate({ ui: 'redoc', title: 'API', documentUrl: '/x', uiAssetsUrl: `/assets${slashes}x${slashes}` });

        expect(html).toContain(`src="/assets${slashes}x/redoc.standalone.js"`);
        expect(generator.generate({ ui: 'redoc', title: 'API', documentUrl: '/x', uiAssetsUrl: '///' })).toContain('src="/redoc.standalone.js"');
        expect(performance.now() - start).toBeLessThan(1000);
    });

    it('should escape the title and the values of the scripts', () => {
        const html = generator.generate({ ui: 'scalar', title: '<b>"API"</b> & co', documentUrl: '/x', uiOptions: { text: '</script>\u2028\u2029' } });

        expect(html).toContain('<title>&lt;b&gt;&quot;API&quot;&lt;/b&gt; &amp; co</title>');
        expect(html).not.toContain('</script>\u2028');
        expect(html).toContain('\\u003c/script>\\u2028\\u2029');
    });
});
