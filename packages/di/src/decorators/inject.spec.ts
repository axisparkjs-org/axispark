import { MetadataKeys, Metadata } from '@axisparkjs/common';
import { Inject } from './inject';
import { InjectionToken, Token } from '../token';

describe('Inject', () => {
    const token = new InjectionToken('token');

    beforeEach(() => {
        jest.restoreAllMocks();
    });

    it('should define metadata for INJECT key and add token name as map to constructor parameters', () => {
        const defineSpy = jest.spyOn(Metadata, 'define').mockImplementation();
        const metadata = new Map<number, Token>();
        metadata.set(0, token);

        class TestClass {
            constructor(@Inject(token) _param: any) {}
        }

        expect(defineSpy).toHaveBeenCalledWith(MetadataKeys.INJECT, { target: TestClass, params: metadata }, TestClass);
    });

    it('should define metadata for INJECT key and add multiple token names as map to constructor parameters', () => {
        class TestClass {
            constructor(@Inject(token) _param1: any, @Inject(token) _param2: any) {}
        }

        const params = new Map([
            [0, token],
            [1, token]
        ]);
        expect(Metadata.get(MetadataKeys.INJECT, TestClass)).toEqual({ target: TestClass, params });
    });

    it('should not change nor inherit the tokens of the parent class', () => {
        class Base {
            constructor(@Inject(token) _param1: any) {}
        }
        class Child extends Base {
            constructor(param1: any, @Inject(token) _param2: any) {
                super(param1);
            }
        }

        expect(Metadata.get(MetadataKeys.INJECT, Base)).toEqual({ target: Base, params: new Map([[0, token]]) });
        expect(Metadata.get(MetadataKeys.INJECT, Child)).toEqual({ target: Child, params: new Map([[1, token]]) });
    });
});
