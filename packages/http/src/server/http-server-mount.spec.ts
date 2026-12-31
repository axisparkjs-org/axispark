import { HttpServer } from '@axisparkjs/common';
import { EventEmitter } from 'node:events';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { HttpServerMount } from './http-server-mount';

describe('HttpServerMount', () => {
    let emitter: EventEmitter;
    let server: HttpServer;

    const request = (url?: string) => ({ url }) as IncomingMessage;
    const response = {} as ServerResponse;
    const head = Buffer.alloc(0);

    const createSocket = () => {
        const socket = {
            end: jest.fn((_data: string, callback: () => void) => callback()),
            destroy: jest.fn()
        };
        return socket as unknown as jest.Mocked<Duplex> & typeof socket;
    };

    beforeEach(() => {
        emitter = new EventEmitter();
        server = emitter as unknown as HttpServer;
    });

    describe('normalizePath', () => {
        it('should add a leading slash and remove trailing and repeated slashes', () => {
            expect(HttpServerMount.normalizePath('graphql')).toBe('/graphql');
            expect(HttpServerMount.normalizePath('//api//graphql/')).toBe('/api/graphql');
            expect(HttpServerMount.normalizePath('/api/graphql///')).toBe('/api/graphql');
        });

        it('should return the root for an empty path or the root', () => {
            expect(HttpServerMount.normalizePath('')).toBe('/');
            expect(HttpServerMount.normalizePath('/')).toBe('/');
            expect(HttpServerMount.normalizePath('///')).toBe('/');
        });

        it('should normalize a path with many repeated slashes in linear time', () => {
            const path = `/graphql${'/'.repeat(100_000)}x`;

            expect(HttpServerMount.normalizePath(path)).toBe('/graphql/x');
            expect(HttpServerMount.normalizePath('/'.repeat(100_000))).toBe('/');
        });
    });

    describe('path', () => {
        it('should be normalized', () => {
            expect(new HttpServerMount(server, 'api//graphql/').path).toBe('/api/graphql');
        });
    });

    describe('mountRequest', () => {
        it('should serve the requests to the path', () => {
            const previous = jest.fn();
            const mounted = jest.fn();
            emitter.on('request', previous);
            new HttpServerMount(server, '/graphql').mountRequest(mounted);

            const req = request('/graphql');
            emitter.emit('request', req, response);

            expect(mounted).toHaveBeenCalledWith(req, response);
            expect(previous).not.toHaveBeenCalled();
        });

        it('should pass the requests to other paths to the previous listeners', () => {
            const previous = jest.fn();
            const mounted = jest.fn();
            emitter.on('request', previous);
            new HttpServerMount(server, '/graphql').mountRequest(mounted);

            const req = request('/users');
            emitter.emit('request', req, response);

            expect(previous).toHaveBeenCalledWith(req, response);
            expect(previous.mock.contexts[0]).toBe(emitter);
            expect(mounted).not.toHaveBeenCalled();
        });

        it('should ignore the query string', () => {
            const mounted = jest.fn();
            new HttpServerMount(server, '/graphql').mountRequest(mounted);

            emitter.emit('request', request('/graphql?query=%7B%7D'), response);

            expect(mounted).toHaveBeenCalledTimes(1);
        });

        it('should match the path with a trailing slash or repeated slashes', () => {
            const mounted = jest.fn();
            new HttpServerMount(server, '/api/graphql/').mountRequest(mounted);

            emitter.emit('request', request('/api/graphql/'), response);
            emitter.emit('request', request('//api//graphql'), response);

            expect(mounted).toHaveBeenCalledTimes(2);
        });

        it('should treat a request without url as the root', () => {
            const mounted = jest.fn();
            new HttpServerMount(server, '/').mountRequest(mounted);

            emitter.emit('request', request(undefined), response);

            expect(mounted).toHaveBeenCalledTimes(1);
        });

        it('should call the previous listeners in their original order', () => {
            const calls: string[] = [];
            emitter.on('request', () => calls.push('first'));
            emitter.on('request', () => calls.push('second'));
            new HttpServerMount(server, '/graphql').mountRequest(jest.fn());

            emitter.emit('request', request('/users'), response);

            expect(calls).toEqual(['first', 'second']);
            expect(emitter.listenerCount('request')).toBe(1);
        });

        it('should replace the mounted listener when it is mounted again', () => {
            const previous = jest.fn();
            const first = jest.fn();
            const second = jest.fn();
            emitter.on('request', previous);
            const mount = new HttpServerMount(server, '/graphql');
            mount.mountRequest(first);
            mount.mountRequest(second);

            emitter.emit('request', request('/graphql'), response);
            emitter.emit('request', request('/users'), response);

            expect(first).not.toHaveBeenCalled();
            expect(second).toHaveBeenCalledTimes(1);
            expect(previous).toHaveBeenCalledTimes(1);
            expect(emitter.listenerCount('request')).toBe(1);
        });
    });

    describe('mountUpgrade', () => {
        it('should serve the upgrades to the path', () => {
            const previous = jest.fn();
            const mounted = jest.fn();
            emitter.on('upgrade', previous);
            new HttpServerMount(server, '/graphql').mountUpgrade(mounted);

            const req = request('/graphql?token=1');
            const socket = createSocket();
            emitter.emit('upgrade', req, socket, head);

            expect(mounted).toHaveBeenCalledWith(req, socket, head);
            expect(previous).not.toHaveBeenCalled();
        });

        it('should pass the upgrades to other paths to the previous listeners in their original order', () => {
            const calls: string[] = [];
            const first = jest.fn(() => calls.push('first'));
            emitter.on('upgrade', first);
            emitter.on('upgrade', () => calls.push('second'));
            new HttpServerMount(server, '/graphql').mountUpgrade(jest.fn());

            const req = request('/ws');
            const socket = createSocket();
            emitter.emit('upgrade', req, socket, head);

            expect(calls).toEqual(['first', 'second']);
            expect(first).toHaveBeenCalledWith(req, socket, head);
            expect(socket.end).not.toHaveBeenCalled();
        });

        it('should answer 404 and destroy the socket for another path without previous listeners', () => {
            const mounted = jest.fn();
            new HttpServerMount(server, '/graphql').mountUpgrade(mounted);

            const socket = createSocket();
            emitter.emit('upgrade', request('/ws'), socket, head);

            expect(mounted).not.toHaveBeenCalled();
            expect(socket.end).toHaveBeenCalledWith(expect.stringMatching(/^HTTP\/1\.1 404 Not Found\r\n/), expect.any(Function));
            expect(socket.destroy).toHaveBeenCalled();
        });

        it('should not change the request listeners', () => {
            const previous = jest.fn();
            emitter.on('request', previous);
            new HttpServerMount(server, '/graphql').mountUpgrade(jest.fn());

            expect(emitter.listeners('request')).toEqual([previous]);
        });
    });

    describe('unmount', () => {
        it('should restore the previous listeners in their original order', () => {
            const firstRequest = jest.fn();
            const secondRequest = jest.fn();
            const upgrade = jest.fn();
            emitter.on('request', firstRequest);
            emitter.on('request', secondRequest);
            emitter.on('upgrade', upgrade);
            const mount = new HttpServerMount(server, '/graphql');
            mount.mountRequest(jest.fn());
            mount.mountUpgrade(jest.fn());

            mount.unmount();

            expect(emitter.listeners('request')).toEqual([firstRequest, secondRequest]);
            expect(emitter.listeners('upgrade')).toEqual([upgrade]);
        });

        it('should remove the upgrade listener when there were no previous listeners', () => {
            const mount = new HttpServerMount(server, '/graphql');
            mount.mountUpgrade(jest.fn());

            mount.unmount();

            expect(emitter.listenerCount('upgrade')).toBe(0);
        });

        it('should be idempotent', () => {
            const previous = jest.fn();
            emitter.on('request', previous);
            const mount = new HttpServerMount(server, '/graphql');
            mount.mountRequest(jest.fn());

            mount.unmount();
            mount.unmount();

            expect(emitter.listeners('request')).toEqual([previous]);
        });

        it('should do nothing when nothing is mounted', () => {
            const previous = jest.fn();
            emitter.on('request', previous);

            new HttpServerMount(server, '/graphql').unmount();

            expect(emitter.listeners('request')).toEqual([previous]);
        });
    });
});
