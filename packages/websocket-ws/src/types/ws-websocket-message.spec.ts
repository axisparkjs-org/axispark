import { WsWebSocketMessage } from './ws-websocket-message';

describe('WsWebSocketMessage', () => {
    it.each(['not json', 'null', '1', '"text"', '[]', '{}', '{"event":1}', '{"event":""}'])('does not parse %s', (raw) => {
        expect(WsWebSocketMessage.parse(raw)).toBeUndefined();
    });

    it('parses the envelope and ignores the ids that are not a string or a number', () => {
        expect(WsWebSocketMessage.parse('{"event":"a","data":{"b":1},"id":0,"other":true}')).toEqual({ event: 'a', data: { b: 1 }, id: 0 });
        expect(WsWebSocketMessage.parse('{"event":"a","id":"x"}')).toEqual({ event: 'a', id: 'x' });
        expect(WsWebSocketMessage.parse('{"event":"a","id":null}')?.id).toBeUndefined();
        expect(WsWebSocketMessage.parse('{"event":"a","id":{}}')?.id).toBeUndefined();
    });

    it('exposes the message and has no ack without an id', () => {
        const message = new WsWebSocketMessage({ event: 'a', data: 1 }, 'raw', jest.fn());

        expect(message).toMatchObject({ event: 'a', data: 1, raw: 'raw' });
        expect(message.ack).toBeUndefined();
    });

    it('sends the acknowledgement only once', () => {
        const reply = jest.fn();
        const message = new WsWebSocketMessage({ event: 'a', id: 0 }, 'raw', reply);

        message.ack?.('first');
        message.ack?.('second');

        expect(reply.mock.calls).toEqual([[{ event: 'ack', id: 0, data: 'first' }]]);
    });
});
