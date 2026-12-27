import { ClientDisconnectedError } from '@axisparkjs/engine';
import { FakeCall } from '../../test/fake-call';
import { GrpcCallSignal } from './grpc-call-signal';
import { GrpcPeer } from './grpc-peer';

describe('gRPC types', () => {
    describe('GrpcPeer', () => {
        it.each([
            ['ipv4:1.2.3.4:5678', '1.2.3.4'],
            ['ipv4:1.2.3.4', '1.2.3.4'],
            ['ipv6:[::1]:5678', '::1'],
            ['ipv6:::1', '::1'],
            ['ipv6:[::1', undefined],
            ['unix:/tmp/socket', undefined],
            ['unknown', undefined]
        ])('parses the address of %s', (peer, address) => {
            expect(new GrpcPeer(peer).address).toBe(address);
        });
    });

    describe('GrpcCallSignal', () => {
        it('is aborted with a ClientDisconnectedError when the call is cancelled', () => {
            const call = new FakeCall();
            const { signal } = new GrpcCallSignal(call as any);
            expect(signal.aborted).toBe(false);

            call.cancel();
            expect(signal.aborted).toBe(true);
            expect(signal.reason).toBeInstanceOf(ClientDisconnectedError);
        });

        it('is aborted when the call is already cancelled', () => {
            const call = new FakeCall();
            call.cancelled = true;
            expect(new GrpcCallSignal(call as any).signal.aborted).toBe(true);
        });
    });
});
