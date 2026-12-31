import { ClassType } from '../types';
import { Metadata } from './metadata';
import { MetadataKey } from './metadata-key';
import { MetadataKeys } from './metadata-keys';

describe('Metadata', () => {
    const testKey: MetadataKey = MetadataKeys.CONSTRUCTABLE;

    class TestClass {
        myMethod(): void {}
    }

    beforeEach(() => {
        jest.restoreAllMocks();
    });

    describe('define', () => {
        it('should call Reflect.defineMetadata with constructor when target is an instance', () => {
            const spy = jest.spyOn(Reflect, 'defineMetadata').mockImplementation();

            const value = { foo: 'bar' };
            const target = new TestClass();

            Metadata.define(testKey, value, target);

            expect(spy).toHaveBeenCalledWith(testKey.value, value, TestClass);
        });

        it('should call Reflect.defineMetadata with target when it is already a constructor', () => {
            const spy = jest.spyOn(Reflect, 'defineMetadata').mockImplementation();

            const value = { foo: 'bar' };

            Metadata.define(testKey, value, TestClass);

            expect(spy).toHaveBeenCalledWith(testKey.value, value, TestClass);
        });

        it('should call Reflect.defineMetadata with normalized target and method name', () => {
            const spy = jest.spyOn(Reflect, 'defineMetadata').mockImplementation();

            const value = { foo: 'bar' };
            const target = new TestClass();

            Metadata.define(testKey, value, target, 'myMethod');

            expect(spy).toHaveBeenCalledWith(testKey.value, value, TestClass, 'myMethod');
        });

        it('should use the target directly when normalizeTarget is false', () => {
            const spy = jest.spyOn(Reflect, 'defineMetadata').mockImplementation();

            const value = { foo: 'bar' };
            const target = new TestClass();

            Metadata.define(testKey, value, target, undefined, false);

            expect(spy).toHaveBeenCalledWith(testKey.value, value, target);
        });

        it('should use the target directly when normalizeTarget is false and propertyKey is provided', () => {
            const spy = jest.spyOn(Reflect, 'defineMetadata').mockImplementation();

            const value = { foo: 'bar' };
            const target = new TestClass();

            Metadata.define(testKey, value, target, 'myMethod', false);

            expect(spy).toHaveBeenCalledWith(testKey.value, value, target, 'myMethod');
        });

        it('should support symbol property keys', () => {
            const spy = jest.spyOn(Reflect, 'defineMetadata').mockImplementation();

            const value = { foo: 'bar' };
            const propertyKey = Symbol('myMethod');
            const target = new TestClass();

            Metadata.define(testKey, value, target, propertyKey);

            expect(spy).toHaveBeenCalledWith(testKey.value, value, TestClass, propertyKey);
        });

        it('should not normalize a constructor target', () => {
            const spy = jest.spyOn(Reflect, 'defineMetadata').mockImplementation();

            const value = { foo: 'bar' };

            Metadata.define(testKey, value, TestClass);

            expect(spy).toHaveBeenCalledWith(testKey.value, value, TestClass);
        });
    });

    describe('get', () => {
        it('should return metadata from Reflect.getMetadata', () => {
            const expected = { foo: 'bar' };
            const spy = jest.spyOn(Reflect, 'getMetadata').mockReturnValue(expected);

            const result = Metadata.get(testKey, new TestClass());

            expect(result).toBe(expected);
            expect(spy).toHaveBeenCalledWith(testKey.value, TestClass);
        });

        it('should return undefined when metadata does not exist', () => {
            jest.spyOn(Reflect, 'getMetadata').mockReturnValue(undefined);

            const result = Metadata.get(testKey, new TestClass());

            expect(result).toBeUndefined();
        });

        it('should return metadata from Reflect.getMetadata with method name', () => {
            const expected = { foo: 'bar' };
            const spy = jest.spyOn(Reflect, 'getMetadata').mockReturnValue(expected);

            const result = Metadata.get(testKey, new TestClass(), 'myMethod');

            expect(result).toBe(expected);
            expect(spy).toHaveBeenCalledWith(testKey.value, TestClass, 'myMethod');
        });

        it('should return undefined when metadata does not exist', () => {
            jest.spyOn(Reflect, 'getMetadata').mockReturnValue(undefined);

            const result = Metadata.get(testKey, new TestClass(), 'myMethod');

            expect(result).toBeUndefined();
        });

        it('should use the target directly when normalizeTarget is false', () => {
            const expected = { foo: 'bar' };
            const spy = jest.spyOn(Reflect, 'getMetadata').mockReturnValue(expected);

            const target = new TestClass();

            const result = Metadata.get(testKey, target, undefined, false);

            expect(result).toBe(expected);
            expect(spy).toHaveBeenCalledWith(testKey.value, target);
        });

        it('should use the target directly when normalizeTarget is false and propertyKey is provided', () => {
            const expected = { foo: 'bar' };
            const spy = jest.spyOn(Reflect, 'getMetadata').mockReturnValue(expected);

            const target = new TestClass();

            const result = Metadata.get(testKey, target, 'myMethod', false);

            expect(result).toBe(expected);
            expect(spy).toHaveBeenCalledWith(testKey.value, target, 'myMethod');
        });

        it('should support symbol property keys', () => {
            const expected = { foo: 'bar' };
            const propertyKey = Symbol('myMethod');
            const spy = jest.spyOn(Reflect, 'getMetadata').mockReturnValue(expected);

            const result = Metadata.get(testKey, new TestClass(), propertyKey);

            expect(result).toBe(expected);
            expect(spy).toHaveBeenCalledWith(testKey.value, TestClass, propertyKey);
        });

        it('should work with a constructor target and property name', () => {
            const expected = { foo: 'bar' };
            const spy = jest.spyOn(Reflect, 'getMetadata').mockReturnValue(expected);

            const result = Metadata.get(testKey, TestClass, 'myMethod');

            expect(result).toBe(expected);
            expect(spy).toHaveBeenCalledWith(testKey.value, TestClass, 'myMethod');
        });
    });

    describe('has', () => {
        it('should return true when metadata exists', () => {
            const spy = jest.spyOn(Reflect, 'hasMetadata').mockReturnValue(true);

            const result = Metadata.has(testKey, new TestClass());

            expect(result).toBe(true);
            expect(spy).toHaveBeenCalledWith(testKey.value, TestClass);
        });

        it('should return false when metadata does not exist', () => {
            jest.spyOn(Reflect, 'hasMetadata').mockReturnValue(false);

            const result = Metadata.has(testKey, new TestClass());

            expect(result).toBe(false);
        });

        it('should return true when metadata exists for method', () => {
            const spy = jest.spyOn(Reflect, 'hasMetadata').mockReturnValue(true);

            const result = Metadata.has(testKey, new TestClass(), 'myMethod');

            expect(result).toBe(true);
            expect(spy).toHaveBeenCalledWith(testKey.value, TestClass, 'myMethod');
        });

        it('should return false when metadata does not exist for method', () => {
            jest.spyOn(Reflect, 'hasMetadata').mockReturnValue(false);

            const result = Metadata.has(testKey, new TestClass(), 'myMethod');

            expect(result).toBe(false);
        });

        it('should use the target directly when normalizeTarget is false', () => {
            const spy = jest.spyOn(Reflect, 'hasMetadata').mockReturnValue(true);

            const target = new TestClass();

            const result = Metadata.has(testKey, target, undefined, false);

            expect(result).toBe(true);
            expect(spy).toHaveBeenCalledWith(testKey.value, target);
        });

        it('should use the target directly when normalizeTarget is false and propertyKey is provided', () => {
            const spy = jest.spyOn(Reflect, 'hasMetadata').mockReturnValue(true);

            const target = new TestClass();

            const result = Metadata.has(testKey, target, 'myMethod', false);

            expect(result).toBe(true);
            expect(spy).toHaveBeenCalledWith(testKey.value, target, 'myMethod');
        });

        it('should support symbol property keys', () => {
            const propertyKey = Symbol('myMethod');
            const spy = jest.spyOn(Reflect, 'hasMetadata').mockReturnValue(true);

            const result = Metadata.has(testKey, new TestClass(), propertyKey);

            expect(result).toBe(true);
            expect(spy).toHaveBeenCalledWith(testKey.value, TestClass, propertyKey);
        });

        it('should work with a constructor target and property name', () => {
            const spy = jest.spyOn(Reflect, 'hasMetadata').mockReturnValue(true);

            const result = Metadata.has(testKey, TestClass, 'myMethod');

            expect(result).toBe(true);
            expect(spy).toHaveBeenCalledWith(testKey.value, TestClass, 'myMethod');
        });
    });

    describe('normalizeTarget', () => {
        it('should return the constructor when target is an instance', () => {
            const target = new TestClass();

            expect(Metadata.normalizeTarget(target)).toBe(TestClass);
        });

        it('should return the target when target is already a constructor', () => {
            expect(Metadata.normalizeTarget(TestClass)).toBe(TestClass);
        });

        it('should return the same constructor reference', () => {
            const target = TestClass;

            expect(Metadata.normalizeTarget(target)).toBe(target);
        });
    });
    describe('version', () => {
        it('should change when metadata is defined on a class, not on a property', () => {
            class Versioned {
                method(): void {}
            }
            const key = new MetadataKey('version-test');
            const start = Metadata.version;

            Metadata.define(key, 1, Versioned, 'method');
            expect(Metadata.version).toBe(start);

            Metadata.define(key, 1, Versioned);
            expect(Metadata.version).toBe(start + 1);
        });
    });

    describe('hasOwn', () => {
        const key = new MetadataKey('has-own-test');

        it('should ignore the metadata of the parent class', () => {
            class Base {
                method(): void {}
            }
            class Child extends Base {}
            Metadata.define(key, 1, Base);
            Metadata.define(key, 1, Base, 'method');

            expect(Metadata.hasOwn(key, Base)).toBe(true);
            expect(Metadata.hasOwn(key, Base, 'method')).toBe(true);
            expect(Metadata.hasOwn(key, Child)).toBe(false);
            expect(Metadata.hasOwn(key, Child, 'method')).toBe(false);
        });
    });

    describe('append', () => {
        const key = new MetadataKey('append-test');
        const item = (target: ClassType, name: string) => ({ target, name });

        it('should inherit the items of the parent class without changing them', () => {
            class Base {}
            class Child extends Base {}
            class Sibling extends Base {}
            Metadata.append(key, item(Base, 'base'), Base);
            Metadata.append(key, item(Child, 'child'), Child.prototype);

            expect(Metadata.get(key, Base)).toEqual([item(Base, 'base')]);
            expect(Metadata.get(key, Child)).toEqual([item(Base, 'base'), item(Child, 'child')]);
            expect(Metadata.get(key, Sibling)).toEqual([item(Base, 'base')]);
        });

        it('should replace only the inherited items that match', () => {
            class Base {}
            class Child extends Base {}
            Metadata.append(key, item(Base, 'a'), Base, 'method');
            Metadata.append(key, item(Base, 'b'), Base, 'method');
            Metadata.append(key, item(Child, 'a'), Child, 'method', (inherited: { target: ClassType; name: string }) => inherited.name === 'a');
            Metadata.append(key, item(Child, 'a'), Child, 'method', (inherited: { target: ClassType; name: string }) => inherited.name === 'a');

            expect(Metadata.get(key, Child, 'method')).toEqual([item(Base, 'b'), item(Child, 'a'), item(Child, 'a')]);
        });
    });
});
