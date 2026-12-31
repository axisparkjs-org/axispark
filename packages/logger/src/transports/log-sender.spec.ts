import { once } from 'node:events';
import { createServer, IncomingMessage, Server } from 'node:http';
import { AddressInfo, Socket } from 'node:net';
import { SimpleFormatter } from '../formatters';
import { LogLevel } from '../log-level';
import { LogTransport } from '../log-transport';
import { Logger } from '../logger';
import { HttpTransport, HttpTransportOptions } from './http-transport';
import { LogResponseError } from './log-response-error';
import { LogSender } from './log-sender';
import { WebhookTransport } from './webhook-transport';

const transports: [string, new (options: HttpTransportOptions) => LogTransport][] = [
    ['HttpTransport', HttpTransport],
    ['WebhookTransport', WebhookTransport]
];

describe.each(transports)('Responses of the endpoint of the %s', (_name, Transport) => {
    let server: Server;
    let url: string;
    let status: number;
    let requests: IncomingMessage[];
    const options = () => ({ url, formatter: new SimpleFormatter(), minLevel: LogLevel.Info, headers: { Authorization: 'Bearer secret' } });

    beforeEach(async () => {
        status = 200;
        requests = [];
        server = createServer((request, response) => {
            requests.push(request);
            request.resume();
            request.on('end', () => response.writeHead(status).end('a'.repeat(1000)));
        }).listen(0);
        await once(server, 'listening');
        url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/token`;
    });

    afterEach(() => {
        server.closeAllConnections();
        server.close();
    });

    it.each([401, 429, 500])('should report a response with the status %i, without the data of the request', async (code) => {
        status = code;
        const onError = jest.fn();
        const logger = new Logger([new Transport({ ...options(), onError })]);

        await logger.info('Test');

        const [error] = onError.mock.calls[0];
        expect(error).toBeInstanceOf(LogResponseError);
        expect(error).toMatchObject({ name: 'LogResponseError', status: code, message: `The log endpoint answered with the status ${code}` });
        expect(JSON.stringify({ ...error, stack: error.stack })).not.toMatch(/secret|token/);
    });

    it('should reject the call to the logger with failOnError', async () => {
        status = 500;
        const logger = new Logger([new Transport({ ...options(), onError: jest.fn(), failOnError: true })]);

        await expect(logger.info('Test')).rejects.toThrow(LogResponseError);
    });

    it('should not report a response with a 2xx status, and reuse the connection', async () => {
        const onError = jest.fn();
        const logger = new Logger([new Transport({ ...options(), onError })]);

        await logger.info('First');
        // The connection is free after the response is processed.
        await new Promise((resolve) => setTimeout(resolve, 20));
        status = 204;
        await logger.info('Second');

        expect(onError).not.toHaveBeenCalled();
        const sockets = new Set<Socket>(requests.map((request) => request.socket));
        expect(requests).toHaveLength(2);
        expect(sockets.size).toBe(1);
    });
});

describe('LogSender', () => {
    it('should accept a 2xx response whose body cannot be read', async () => {
        const response = { ok: true, status: 200, arrayBuffer: jest.fn().mockRejectedValue(new Error('terminated')) };
        const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(response as any);

        await expect(new LogSender({ url: 'http://localhost' }).send('{}')).resolves.toBeUndefined();
        fetchMock.mockRestore();
    });
});
