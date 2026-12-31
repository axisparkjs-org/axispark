import { ExecutionTimeoutError, PipeStepError, PipeStepValidationError } from '@axisparkjs/engine';
import { status } from '@grpc/grpc-js';
import * as errors from './grpc-errors';
import { GrpcError } from './grpc-error';
import { GrpcErrorMapper } from './grpc-error-mapper';

describe('gRPC errors', () => {
    it.each(Object.entries(errors))('%s has its status code and name', (name, ErrorClass) => {
        const error = new (ErrorClass as new (message: string, options?: object) => GrpcError)('message', { metadata: { a: 'b' }, cause: 'c' });
        const code = name
            .replace(/^Grpc|Error$/g, '')
            .replace(/([a-z])([A-Z])/g, '$1_$2')
            .toUpperCase();
        expect(error).toBeInstanceOf(GrpcError);
        expect(error.code).toBe(status[code as keyof typeof status]);
        expect(error.name).toBe(name);
        expect(error.metadata).toEqual({ a: 'b' });
        expect(error.cause).toBe('c');
    });

    it('has no cause nor metadata by default', () => {
        const error = new GrpcError('message', status.ABORTED);
        expect(error.cause).toBeUndefined();
        expect(error.metadata).toBeUndefined();
    });
});

describe('GrpcErrorMapper', () => {
    const named = (name: string) => Object.assign(new Error(name), { name });
    const withStatus = (httpStatus: number) => Object.assign(new Error(`http ${httpStatus}`), { status: httpStatus });
    afterEach(() => GrpcErrorMapper.configure({}));

    it('returns the gRPC errors as they are', () => {
        const error = new errors.GrpcNotFoundError('missing');
        expect(GrpcErrorMapper.map(error)).toBe(error);
    });

    it.each([
        [new PipeStepValidationError({ parameter: 'x' } as any, 'bad'), status.INVALID_ARGUMENT],
        [new PipeStepError({ parameter: 'x' } as any, 'bad'), status.INVALID_ARGUMENT],
        [named('AuthenticationError'), status.UNAUTHENTICATED],
        [named('AuthorizationError'), status.PERMISSION_DENIED],
        [new ExecutionTimeoutError(10, 'grpc'), status.DEADLINE_EXCEEDED],
        [withStatus(400), status.INVALID_ARGUMENT],
        [withStatus(401), status.UNAUTHENTICATED],
        [withStatus(403), status.PERMISSION_DENIED],
        [withStatus(404), status.NOT_FOUND],
        [withStatus(409), status.ALREADY_EXISTS],
        [withStatus(412), status.FAILED_PRECONDITION],
        [withStatus(429), status.RESOURCE_EXHAUSTED],
        [withStatus(501), status.UNIMPLEMENTED],
        [withStatus(503), status.UNAVAILABLE]
    ])('maps %s to its status keeping the message', (error, code) => {
        const mapped = GrpcErrorMapper.map(error);
        expect(mapped.code).toBe(code);
        expect(mapped.message).toBe(error.message);
        expect(mapped.cause).toBe(error);
    });

    it('masks the other errors as INTERNAL', () => {
        expect(GrpcErrorMapper.map(withStatus(418))).toMatchObject({ code: status.INTERNAL, message: 'Internal server error' });
        expect(GrpcErrorMapper.map(Object.assign(new Error('x'), { status: '404' }))).toMatchObject({ code: status.INTERNAL });
        expect(GrpcErrorMapper.map('text')).toMatchObject({ code: status.INTERNAL, message: 'Internal server error' });
    });

    it('keeps the message of the other errors when maskErrors is disabled', () => {
        GrpcErrorMapper.configure({ maskErrors: false });
        expect(GrpcErrorMapper.map(new Error('secret'))).toMatchObject({ code: status.INTERNAL, message: 'secret' });
        expect(GrpcErrorMapper.map('text')).toMatchObject({ code: status.INTERNAL, message: 'text' });
    });
});
