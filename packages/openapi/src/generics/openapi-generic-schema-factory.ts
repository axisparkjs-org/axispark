import { ClassType, Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiObjectMetadata } from '../metadata/openapi-object-metadata';
import { OpenApiPropertyMetadata } from '../metadata/openapi-property-metadata';
import { OpenApiSchemaMetadata } from '../metadata/openapi-schema-metadata';
import { OpenApiGenericError } from './openapi-generic-error';

/** A type that replaces a generic parameter: a schema class or a primitive type. */
export type OpenApiGenericArgument = ClassType | 'string' | 'number' | 'integer' | 'boolean';

/** The types of the generic parameters of a wrapper, by parameter name: `{ T: Todo }`. */
export type OpenApiGenericArguments = Record<string, OpenApiGenericArgument>;

/**
 * Creates the schemas of generic wrappers, such as a page or an envelope, so one class documents every wrapped type. A generic parameter
 * is a placeholder class, which the properties of the wrapper use as their type; a concrete schema is a new class with the properties
 * of the wrapper and the placeholders replaced. The concrete schemas are created once per wrapper and arguments, and named after them
 * (`Page` of `Todo` is `PageTodo`), so the routes that use the same combination share the schema.
 */
export class OpenApiGenericSchemaFactoryStatic {
    private readonly parameters = new Map<string, ClassType>();
    private readonly parameterNames = new WeakMap<ClassType, string>();
    private readonly schemas = new WeakMap<ClassType, Map<string, ClassType>>();

    /**
     * Returns the placeholder of a generic parameter, the same class for the same name.
     * @param name The name of the parameter, such as `T`.
     * @returns The placeholder class, to use as the `type` of the properties of the wrapper.
     */
    public parameter(name: string): ClassType {
        let placeholder = this.parameters.get(name);
        if (!placeholder) {
            placeholder = this.namedClass(`Generic${name}`);
            this.parameters.set(name, placeholder);
            this.parameterNames.set(placeholder, name);
            Metadata.define(
                MetadataKeys.OPENAPI_SCHEMA,
                { target: placeholder, type: placeholder, description: `The generic parameter ${name}, replaced by OpenApiGenericOf.` },
                placeholder
            );
        }
        return placeholder;
    }

    /**
     * Returns the concrete schema of a wrapper with the given types.
     * @param wrapper The generic wrapper, a class with `@OpenApiProperty` properties that use `OpenApiGeneric()` placeholders.
     * @param args The type of each generic parameter.
     * @returns A schema class, the same for the same wrapper and arguments.
     */
    public of(wrapper: ClassType, args: OpenApiGenericArguments): ClassType {
        const names = this.parameterOrder(wrapper, args);
        const key = names.map((name) => `${name}=${this.argumentName(args[name])}`).join('&');
        let ofWrapper = this.schemas.get(wrapper);
        if (!ofWrapper) {
            ofWrapper = new Map();
            this.schemas.set(wrapper, ofWrapper);
        }
        let schema = ofWrapper.get(key);
        if (!schema) {
            schema = this.createSchema(wrapper, args, names);
            ofWrapper.set(key, schema);
        }
        return schema;
    }

    private createSchema(wrapper: ClassType, args: OpenApiGenericArguments, names: string[]): ClassType {
        const wrapperSchema = Metadata.get<OpenApiSchemaMetadata>(MetadataKeys.OPENAPI_SCHEMA, wrapper);
        const name = `${wrapperSchema?.name ?? wrapper.name}${names.map((parameter) => this.argumentName(args[parameter])).join('')}`;
        const schema = this.namedClass(name);

        Metadata.define(MetadataKeys.OPENAPI_SCHEMA, { ...wrapperSchema, target: schema, type: schema, name }, schema);
        const properties = Metadata.get<OpenApiPropertyMetadata[]>(MetadataKeys.OPENAPI_PROPERTY, wrapper) ?? [];
        Metadata.define(
            MetadataKeys.OPENAPI_PROPERTY,
            properties.map((property) => ({ ...this.replace(property, args), target: schema, propertyKey: property.propertyKey })),
            schema
        );
        return schema;
    }

    // The parameters in the order the wrapper uses them (`Envelope<T, M>` is `EnvelopeTodoMeta`), then the unused ones by name.
    private parameterOrder(wrapper: ClassType, args: OpenApiGenericArguments): string[] {
        const used: string[] = [];
        const visit = (metadata: OpenApiObjectMetadata) => {
            const name = typeof metadata.type === 'function' ? this.parameterNames.get(metadata.type) : undefined;
            if (name !== undefined && name in args && !used.includes(name)) used.push(name);
            if ('items' in metadata && metadata.items) metadata.items.forEach(visit);
        };
        (Metadata.get<OpenApiPropertyMetadata[]>(MetadataKeys.OPENAPI_PROPERTY, wrapper) ?? []).forEach(visit);
        return [
            ...used,
            ...Object.keys(args)
                .filter((name) => !used.includes(name))
                .sort()
        ];
    }

    // Replaces the placeholders in the type of an object and in its items, at any depth.
    private replace<T extends OpenApiObjectMetadata>(metadata: T, args: OpenApiGenericArguments): T {
        const placeholder = typeof metadata.type === 'function' ? this.parameterNames.get(metadata.type) : undefined;
        if (placeholder !== undefined && !(placeholder in args)) {
            throw new OpenApiGenericError(`The generic parameter '${placeholder}' has no type: pass it to OpenApiGenericOf.`);
        }
        const replaced = { ...metadata, type: placeholder !== undefined ? args[placeholder] : metadata.type } as T;
        if (replaced.type === 'array' && 'items' in metadata && metadata.items) {
            (replaced as { items: OpenApiObjectMetadata[] }).items = metadata.items.map((item) => this.replace(item, args));
        }
        return replaced;
    }

    private argumentName(argument: OpenApiGenericArgument): string {
        if (typeof argument === 'string') return argument.charAt(0).toUpperCase() + argument.slice(1);
        return Metadata.get<OpenApiSchemaMetadata>(MetadataKeys.OPENAPI_SCHEMA, argument)?.name ?? argument.name;
    }

    private namedClass(name: string): ClassType {
        const type = class {}; // eslint-disable-line @typescript-eslint/no-extraneous-class -- the schema only carries metadata
        Object.defineProperty(type, 'name', { value: name });
        return type as ClassType;
    }
}

/** The factory of the generic schemas. */
export const OpenApiGenericSchemaFactory = new OpenApiGenericSchemaFactoryStatic();

/**
 * Returns the placeholder of a generic parameter, for the `type` of a property of a generic wrapper.
 *
 * ```typescript
 * @OpenApiSchema()
 * class Page<T> {
 *     @OpenApiProperty({ type: 'array', items: [{ type: OpenApiGeneric('T') }] })
 *     items: T[];
 * }
 * ```
 * @param name The name of the parameter, such as `T`.
 * @returns The placeholder class.
 */
export const OpenApiGeneric = (name: string): ClassType => OpenApiGenericSchemaFactory.parameter(name);

/**
 * Returns the schema of a generic wrapper with the given types, named after them (`PageTodo`) and shared by every route that uses it.
 *
 * ```typescript
 * @OpenApiResponse({ statusCode: 200, type: OpenApiGenericOf(Page, { T: Todo }) })
 * ```
 * @param wrapper The generic wrapper.
 * @param args The type of each generic parameter: a schema class or a primitive type.
 * @returns The schema class.
 */
export const OpenApiGenericOf = (wrapper: ClassType, args: OpenApiGenericArguments): ClassType => OpenApiGenericSchemaFactory.of(wrapper, args);
