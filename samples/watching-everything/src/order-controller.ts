import { Readable } from 'node:stream';
import { Cache, RateLimit, Signal, Timeout } from '@axisparkjs/engine';
import { Controller, Get, HttpResults, NotFoundError, Path } from '@axisparkjs/http';
import { Logger } from '@axisparkjs/logger';

const orders = new Map([
    ['1', { id: '1', product: 'Keyboard', status: 'shipped' }],
    ['2', { id: '2', product: 'Mouse', status: 'pending' }]
]);

@Controller('orders')
export class OrderController {
    constructor(private readonly logger: Logger) {}

    /** The span is `GET /api/orders/:id`, never the requested path. The log entry has the trace_id and the span_id of the request. */
    @Get(':id')
    async find(@Path('id') id: string) {
        const order = orders.get(id);
        // A 404 is an expected error: the outcome is `error`, but the span is not marked as an error.
        if (!order) throw new NotFoundError(`Order ${id} not found`);

        await this.logger.info(`Order ${id} found`);
        return order;
    }

    /** The second request is served from the cache: `axispark.cache.hit=true` and `axispark.cache.requests{outcome="hit"}`. */
    @Get()
    @Cache({ ttl: 10_000 })
    list() {
        return [...orders.values()];
    }

    /** The second request of a client in a minute is rejected and counted in `axispark.rate_limit.rejections`. */
    @Get(':id/tracking')
    @RateLimit({ limit: 1 })
    tracking(@Path('id') id: string) {
        return { id, carrier: 'AxiSpark Express' };
    }

    /**
     * Exceeds its timeout: the outcome is `timeout`, and the span is marked as an error. When the client disconnects first, the signal is
     * aborted and the handler rejects with its reason: the outcome is `aborted`, which is not an error.
     */
    @Get('reports/slow')
    @Timeout(100)
    async slowReport(@Signal() signal: AbortSignal) {
        await new Promise((resolve, reject) => {
            const timer = setTimeout(resolve, 1_000);
            signal.addEventListener(
                'abort',
                () => {
                    clearTimeout(timer);
                    reject(signal.reason);
                },
                { once: true }
            );
        });
        return { report: 'never sent' };
    }

    /** The stream fails before its first byte, so the HttpEngine answers 500: the span and the histogram have the status code 500. */
    @Get('reports/export')
    export() {
        const stream = new Readable({
            read() {
                this.destroy(new Error('The warehouse API failed'));
            }
        });
        return HttpResults.Stream(stream, 'orders.csv', 'text/csv');
    }
}
