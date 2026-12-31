import { Metadata } from '@grpc/grpc-js';

/**
 * The metadata of a response or of its trailers: a `Metadata` of `@grpc/grpc-js`, or an object whose keys are the metadata keys. The
 * values of the keys that end with `-bin` are binary.
 */
export type GrpcMetadataInit = Metadata | Record<string, string | Buffer | (string | Buffer)[]>;

/**
 * A static class that creates the `Metadata` of `@grpc/grpc-js` from plain objects.
 */
export class GrpcMetadataBuilderStatic {
    /**
     * Creates a metadata from an object, or returns the metadata given.
     * @param init The metadata or an object with its keys and values.
     * @returns The metadata, or undefined without values.
     */
    public build(init: GrpcMetadataInit | undefined): Metadata | undefined {
        if (init === undefined || init instanceof Metadata) return init;

        const metadata = new Metadata();
        for (const [key, value] of Object.entries(init)) {
            for (const item of Array.isArray(value) ? value : [value]) metadata.add(key, item);
        }
        return metadata;
    }
}

/**
 * A singleton instance of GrpcMetadataBuilderStatic.
 */
export const GrpcMetadataBuilder = new GrpcMetadataBuilderStatic();
