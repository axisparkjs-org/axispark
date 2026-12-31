/** The maximum number of values that are copied from an object that `JSON.stringify` rejects, because its size can be exponential. */
const MAX_VALUES = 10_000;

/** The maximum depth of the values that are copied. */
const MAX_DEPTH = 50;

/** The state of the copy of an object. */
interface CopyState {
    /** The objects that contain the current value, to find the circular references. */
    readonly ancestors: object[];
    values: number;
}

/**
 * Static class that serializes the data of the log entries as JSON, whatever it is, so an entry is never lost because of its data.
 */
export class LogSerializerStatic {
    /**
     * Serializes a value. A value that `JSON.stringify` accepts has the same result. Otherwise, the circular references are replaced with
     * `[Circular]`, the `BigInt` values are written as text, and a value whose getter or `toJSON()` throws is replaced with the error.
     * @param value The value.
     * @param space The number of spaces of the indentation. Without it, the result has a single line.
     * @returns The JSON text.
     */
    public serialize(value: unknown, space?: number): string {
        try {
            return JSON.stringify(value, undefined, space) ?? '';
        } catch {
            // The copy is only made when it is needed, so the normal case has no extra cost.
            return JSON.stringify(this.copy(value, { ancestors: [], values: 0 }), undefined, space) ?? '';
        }
    }

    /**
     * Merges two objects. The properties of the second one have priority. A property whose getter throws is replaced with the error.
     * @param first The first object.
     * @param second The second object.
     * @returns A new object.
     */
    public merge(first: Record<string, unknown>, second: Record<string, unknown>): Record<string, unknown> {
        try {
            return { ...first, ...second };
        } catch {
            const merged: Record<string, unknown> = {};
            for (const source of [first, second]) {
                for (const key of Object.keys(source)) merged[key] = this.guard(() => source[key]);
            }
            return merged;
        }
    }

    private guard(read: () => unknown): unknown {
        try {
            return read();
        } catch (error) {
            return `[Error: ${error instanceof Error ? error.message : 'unknown'}]`;
        }
    }

    /* Copies a value with the rules of `JSON.stringify`, into another one that it accepts. */
    private copy(value: unknown, state: CopyState): unknown {
        if (typeof value === 'bigint') return value.toString();
        if (typeof value !== 'object' || value === null) return value;
        if (state.ancestors.includes(value)) return '[Circular]';
        if (state.ancestors.length >= MAX_DEPTH || state.values >= MAX_VALUES) return '[Truncated]';

        state.values++;
        state.ancestors.push(value);
        const result = this.guard(() => {
            const { toJSON } = value as { toJSON?: unknown };
            if (typeof toJSON !== 'function') return this.copyObject(value, state);

            const json: unknown = toJSON.call(value);
            return typeof json === 'object' && json !== null ? this.copyObject(json, state) : this.copy(json, state);
        });
        state.ancestors.pop();
        return result;
    }

    private copyObject(value: object, state: CopyState): unknown {
        if (Array.isArray(value)) return value.map((item) => this.copy(item, state));
        if (value instanceof String || value instanceof Number || value instanceof Boolean) return value.valueOf();

        // Without a prototype, a property such as `__proto__` is a normal one.
        const copy: Record<string, unknown> = Object.create(null);
        for (const key of Object.keys(value)) {
            const property = this.guard(() => (value as Record<string, unknown>)[key]);
            // JSON.stringify omits the functions, and a copied `toJSON` would be called.
            if (typeof property !== 'function') copy[key] = this.copy(property, state);
        }
        return copy;
    }
}

/**
 * Serializes the data of the log entries as JSON, without failing.
 */
export const LogSerializer = new LogSerializerStatic();
