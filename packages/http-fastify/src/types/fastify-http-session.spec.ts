import { FastifySessionObject } from '@fastify/session';
import { FastifyHttpSession } from './fastify-http-session';

interface TestSession {
    userId: string;
    role: string;
}

describe('FastifyHttpSession', () => {
    let session: FastifySessionObject & Partial<{ data: TestSession }>;
    let request: { session?: (FastifySessionObject & Partial<{ data: TestSession }>) | null };
    let httpSession: FastifyHttpSession<TestSession>;

    beforeEach(() => {
        session = {
            sessionId: 'session-id',
            encryptedSessionId: 'encrypted-session-id',
            cookie: {},
            data: {
                userId: '1',
                role: 'admin'
            },
            save: jest.fn().mockResolvedValue(undefined),
            reload: jest.fn().mockResolvedValue(undefined),
            regenerate: jest.fn().mockResolvedValue(undefined),
            destroy: jest.fn().mockResolvedValue(undefined),
            touch: jest.fn()
        } as unknown as FastifySessionObject & Partial<{ data: TestSession }>;

        request = { session };
        httpSession = new FastifyHttpSession<TestSession>(request);
    });

    describe('properties', () => {
        it('should return the session id', () => {
            expect(httpSession.id).toBe('session-id');
        });

        it('should return the session data', () => {
            expect(httpSession.data).toBe((session as any).data);
        });
    });

    describe('get', () => {
        it('should return an existing value', () => {
            expect(httpSession.get('userId')).toBe('1');
        });

        it('should return another existing value', () => {
            expect(httpSession.get('role')).toBe('admin');
        });

        it('should return undefined for a missing value', () => {
            expect(httpSession.get('missing' as never)).toBeUndefined();
        });
    });

    describe('set', () => {
        it('should set a value', () => {
            httpSession.set('userId', '2');

            expect((session as any).data.userId).toBe('2');
        });
    });

    describe('has', () => {
        it('should return true when the key exists', () => {
            expect(httpSession.has('userId')).toBe(true);
        });

        it('should return false when the key does not exist', () => {
            expect(httpSession.has('missing' as never)).toBe(false);
        });
    });

    describe('delete', () => {
        it('should delete an existing key', () => {
            expect(httpSession.delete('userId')).toBe(true);

            expect((session as any).data.userId).toBeUndefined();
        });
    });

    describe('clear', () => {
        it('should remove only session data', () => {
            httpSession.clear();

            expect((session as any).data).toEqual({});

            expect(session.sessionId).toBe('session-id');
            expect(session.encryptedSessionId).toBe('encrypted-session-id');
            expect(session.cookie).toBeDefined();
            expect(session.save).toBeDefined();
            expect(session.regenerate).toBeDefined();
            expect(session.destroy).toBeDefined();
            expect(session.touch).toBeDefined();
        });
    });

    describe('save', () => {
        it('should resolve when save succeeds', async () => {
            await expect(httpSession.save()).resolves.toBeUndefined();

            expect(session.save).toHaveBeenCalled();
        });

        it('should reject when save fails', async () => {
            const error = new Error('save');

            (session.save as jest.Mock).mockRejectedValue(error);

            await expect(httpSession.save()).rejects.toThrow(error);
        });
    });

    describe('reload', () => {
        it('should resolve when reload succeeds', async () => {
            await expect(httpSession.reload()).resolves.toBeUndefined();

            expect(session.reload).toHaveBeenCalled();
        });

        it('should reject when reload fails', async () => {
            const error = new Error('reload');

            (session.reload as jest.Mock).mockRejectedValue(error);

            await expect(httpSession.reload()).rejects.toThrow(error);
        });
    });

    describe('regenerate', () => {
        it('should resolve when regenerate succeeds', async () => {
            await expect(httpSession.regenerate()).resolves.toBeUndefined();

            expect(session.regenerate).toHaveBeenCalled();
        });

        it('should reject when regenerate fails', async () => {
            const error = new Error('regenerate');

            (session.regenerate as jest.Mock).mockRejectedValue(error);

            await expect(httpSession.regenerate()).rejects.toThrow(error);
        });
    });

    describe('destroy', () => {
        it('should resolve when destroy succeeds', async () => {
            await expect(httpSession.destroy()).resolves.toBeUndefined();

            expect(session.destroy).toHaveBeenCalled();
        });

        it('should reject when destroy fails', async () => {
            const error = new Error('destroy');

            (session.destroy as jest.Mock).mockRejectedValue(error);

            await expect(httpSession.destroy()).rejects.toThrow(error);
        });
    });

    describe('replaced session', () => {
        it('should read and write the session that replaced the first one', () => {
            const replaced = { data: { role: 'user' } } as any;
            request.session = replaced;

            httpSession.set('userId', '3');

            expect(replaced.data).toEqual({ role: 'user', userId: '3' });
            expect((session as any).data.userId).toBe('1');
        });

        it('should create the data of a new session', () => {
            request.session = {} as any;

            expect(httpSession.get('userId')).toBeUndefined();
        });

        it('should keep the last session when it is destroyed', () => {
            expect(httpSession.get('userId')).toBe('1');
            request.session = null;

            expect(httpSession.get('userId')).toBe('1');
        });
    });

    describe('touch', () => {
        it('should call touch', async () => {
            await httpSession.touch();

            expect(session.touch).toHaveBeenCalled();
        });
    });

    describe('constructor', () => {
        it('should not modify a session without data until a value is set', () => {
            const sessionWithoutData = {
                sessionId: 'session-id',
                encryptedSessionId: 'encrypted-session-id',
                cookie: {},
                save: jest.fn().mockResolvedValue(undefined),
                regenerate: jest.fn().mockResolvedValue(undefined),
                destroy: jest.fn().mockResolvedValue(undefined),
                touch: jest.fn()
            } as unknown as FastifySessionObject;

            const wrapper = new FastifyHttpSession<TestSession>({ session: sessionWithoutData });

            expect(wrapper.data).toEqual({});
            expect(wrapper.get('userId')).toBeUndefined();
            expect(wrapper.has('userId')).toBe(false);
            expect(wrapper.delete('userId')).toBe(true);
            wrapper.clear();
            expect(sessionWithoutData).not.toHaveProperty('data');

            wrapper.set('userId', '1');
            expect((sessionWithoutData as any).data).toEqual({ userId: '1' });
            expect(wrapper.get('userId')).toBe('1');
        });

        it('should preserve existing data', () => {
            expect(httpSession.data).toEqual({
                userId: '1',
                role: 'admin'
            });
        });
    });
});
