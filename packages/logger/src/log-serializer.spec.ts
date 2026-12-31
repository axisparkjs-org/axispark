import { JsonFormatter, PrettyFormatter, SimpleFormatter, TemplateFormatter, XmlFormatter } from './formatters';
import { LogFormatter } from './log-formatter';
import { LogLevel } from './log-level';
import { LogSerializer } from './log-serializer';
import { Logger } from './logger';
import { HttpTransport, MemoryTransport } from './transports';

describe('LogSerializer', () => {
    const circular = (extra: object = {}): Record<string, unknown> => {
        const value: Record<string, unknown> = { ...extra };
        value.self = value;
        return value;
    };
    const parse = (value: unknown) => JSON.parse(LogSerializer.serialize(value));

    describe('serialize', () => {
        it('should have the same result as JSON.stringify for the values that it accepts', () => {
            const value = { a: 1, date: new Date(0), list: [undefined, () => 1], none: undefined, nested: { b: 'x' } };

            expect(LogSerializer.serialize(value)).toBe(JSON.stringify(value));
            expect(LogSerializer.serialize(value, 2)).toBe(JSON.stringify(value, null, 2));
            expect(LogSerializer.serialize(undefined)).toBe('');
        });

        it('should replace the circular references, and keep the repeated ones', () => {
            const shared = { id: 1 };

            expect(parse(circular({ first: shared, second: shared, list: [shared] }))).toEqual({
                first: shared,
                second: shared,
                list: [shared],
                self: '[Circular]'
            });
        });

        it('should write the BigInt values as text', () => {
            expect(parse({ id: 1n, list: [2n], nested: { id: 3n }, text: new String('a'), date: new Date(0) })).toEqual({
                id: '1',
                list: ['2'],
                nested: { id: '3' },
                text: 'a',
                date: '1970-01-01T00:00:00.000Z'
            });
            expect(LogSerializer.serialize(1n)).toBe('"1"');
        });

        it('should replace only the values whose getter or toJSON() throws', () => {
            const value = {
                ok: 1,
                get getter() {
                    throw new Error('closed');
                },
                json: {
                    toJSON() {
                        throw new TypeError('detached');
                    }
                },
                text: {
                    toJSON() {
                        throw 'text';
                    }
                }
            };

            expect(parse(value)).toEqual({ ok: 1, getter: '[Error: closed]', json: '[Error: detached]', text: '[Error: unknown]' });
        });

        it('should use the result of toJSON() in the values that are copied', () => {
            const user = { id: 1n, password: 'secret', toJSON: () => ({ id: 1n, toJSON: () => 'not called' }) };

            expect(parse({ user, id: { toJSON: () => 2n }, fn: () => 1 })).toEqual({ user: { id: '1' }, id: '2' });
        });

        it('should keep the properties with a special name', () => {
            expect(LogSerializer.serialize({ id: 1n, ['__proto__']: { a: 1 } })).toBe('{"id":"1","__proto__":{"a":1}}');
        });

        it('should cut the values that are too deep or too large', () => {
            let deep: object = {};
            for (let depth = 0; depth < 100; depth++) deep = { deep };
            // Every node references all the others, so the number of paths is exponential.
            const nodes: Record<string, unknown>[] = Array.from({ length: 30 }, () => ({}));
            for (const node of nodes) nodes.forEach((other, index) => (node[index] = other));

            expect(LogSerializer.serialize({ id: 1n, deep })).toContain('[Truncated]');
            const text = LogSerializer.serialize(nodes);
            expect(text).toContain('[Truncated]');
            expect(text.length).toBeLessThan(10_000_000);
        });
    });

    describe('merge', () => {
        it('should merge the objects, also when a getter throws', () => {
            const failing = {
                b: 2,
                get c() {
                    throw new Error('closed');
                }
            };

            expect(LogSerializer.merge({ a: 1, b: 1 }, { b: 2 })).toEqual({ a: 1, b: 2 });
            expect(LogSerializer.merge({ a: 1, b: 1 }, failing)).toEqual({ a: 1, b: 2, c: '[Error: closed]' });
        });
    });

    describe('entries', () => {
        const formatters: [string, LogFormatter][] = [
            ['JsonFormatter', new JsonFormatter()],
            ['PrettyFormatter', new PrettyFormatter()],
            ['SimpleFormatter', new SimpleFormatter()],
            ['TemplateFormatter', new TemplateFormatter('{message} {metadata}')],
            ['XmlFormatter', new XmlFormatter()]
        ];

        it.each(formatters)('should always be formatted by the %s', (_name, formatter) => {
            const entry = { timestamp: new Date(), level: LogLevel.Info, message: 'Paid', scopes: [], metadata: circular({ id: 7n }) };
            const text = formatter.format(entry);

            expect(text).toContain('Paid');
            expect(text).toMatch(/"id": ?"7"/);
            expect(text).toContain('[Circular]');
        });

        it('should always be sent by the HttpTransport', async () => {
            const fetchMock = jest.spyOn(global, 'fetch').mockImplementation(async () => new Response());
            const onError = jest.fn();
            const transport = new HttpTransport({ url: 'http://localhost', formatter: new JsonFormatter(), minLevel: LogLevel.Info, onError });

            await new Logger([transport]).error('Failed', new Error('Declined', { cause: circular() }), circular({ id: 7n }));

            const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string);
            expect(body).toMatchObject({ message: 'Failed', metadata: { id: '7', self: '[Circular]' }, error: { cause: { self: '[Circular]' } } });
            expect(onError).not.toHaveBeenCalled();
            fetchMock.mockRestore();
        });

        it('should be written when the metadata is merged with the metadata of the logger', async () => {
            const transport = new MemoryTransport({ formatter: new JsonFormatter(), minLevel: LogLevel.Info });
            const write = jest.spyOn(transport, 'write');
            const metadata = {
                get socket() {
                    throw new Error('closed');
                }
            };

            await new Logger([transport]).child('Http', { requestId: '1' }).info('Request', metadata);

            expect(write).toHaveBeenCalledWith(expect.objectContaining({ metadata: { requestId: '1', socket: '[Error: closed]' } }));
        });
    });
});
