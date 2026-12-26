import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiSecurity } from './openapi-security';

describe('OpenApiSecurity', () => {
    it('should define the requirements of a class', () => {
        @OpenApiSecurity([{ bearer: [] }])
        class Reports {}

        expect(Metadata.get(MetadataKeys.OPENAPI_SECURITY, Reports)).toEqual({ target: Reports, propertyKey: undefined, requirements: [{ bearer: [] }] });
    });

    it('should define the requirements of a method', () => {
        class Reports {
            @OpenApiSecurity([])
            preview() {}
        }

        expect(Metadata.get(MetadataKeys.OPENAPI_SECURITY, Reports, 'preview')).toEqual({ target: Reports, propertyKey: 'preview', requirements: [] });
        expect(Metadata.get(MetadataKeys.OPENAPI_SECURITY, Reports)).toBeUndefined();
    });
});
