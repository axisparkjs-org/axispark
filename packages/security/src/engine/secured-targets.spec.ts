import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { ClassRegistry } from '@axisparkjs/di';
import { ExecutionTransport } from '@axisparkjs/engine';
import { Secured } from '../decorators';
import { SecuredTargets } from './secured-targets';

@Secured({ policies: [] })
class SecuredClass {
    handle(): void {}
}

class SecuredMethod {
    @Secured({ policies: [] })
    handle(): void {}
    open(): void {}
}

class Public {
    handle(): void {}
}

describe('SecuredTargets', () => {
    it('should detect the metadata of the class and of the method', () => {
        expect(SecuredTargets.isSecured(SecuredClass, 'handle')).toBe(true);
        expect(SecuredTargets.isSecured(SecuredMethod, 'handle')).toBe(true);
        expect(SecuredTargets.isSecured(SecuredMethod, 'open')).toBe(false);
        expect(SecuredTargets.isSecured(Public, 'handle')).toBe(false);
    });

    describe('getExcluded', () => {
        const register = (key: (typeof MetadataKeys)[keyof typeof MetadataKeys], ...targets: any[]) => {
            for (const target of targets) {
                Metadata.define(key, { target }, target);
                ClassRegistry.register(target);
            }
        };

        beforeAll(() => {
            register(MetadataKeys.CONTROLLER, SecuredClass);
            register(MetadataKeys.WEBSOCKET, SecuredMethod, Public);
        });

        afterAll(() => [SecuredClass, SecuredMethod, Public].forEach((target) => ClassRegistry.remove(target)));

        it('should return the classes with secured handlers of the excluded transports', () => {
            expect(SecuredTargets.getExcluded([ExecutionTransport.Http])).toEqual([{ transport: ExecutionTransport.WebSocket, target: SecuredMethod }]);
            expect(SecuredTargets.getExcluded([])).toHaveLength(2);
        });

        it('should return nothing when every transport is included', () => {
            expect(SecuredTargets.getExcluded([ExecutionTransport.All])).toEqual([]);
        });
    });
});
