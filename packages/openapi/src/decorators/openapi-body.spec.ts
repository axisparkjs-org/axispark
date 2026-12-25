import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { OpenApiBody } from './openapi-body';

describe('OpenApiBody', () => {
    it('should define the body metadata of a method', () => {
        class Todos {
            @OpenApiBody({ description: 'The todo', required: true })
            create() {}

            @OpenApiBody()
            update() {}
        }

        expect(Metadata.get(MetadataKeys.OPENAPI_BODY, Todos, 'create')).toEqual({
            target: Todos,
            propertyKey: 'create',
            description: 'The todo',
            required: true
        });
        expect(Metadata.get(MetadataKeys.OPENAPI_BODY, Todos, 'update')).toEqual({ target: Todos, propertyKey: 'update' });
    });
});
