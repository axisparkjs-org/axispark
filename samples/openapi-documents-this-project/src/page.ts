import { OpenApiGeneric, OpenApiProperty, OpenApiSchema } from '@axisparkjs/openapi';

// One wrapper documents the pages of every type: OpenApiGenericOf(Page, { T: Todo }) is the schema PageTodo.
@OpenApiSchema({ description: 'A page of items' })
export class Page<T> {
    @OpenApiProperty({ type: 'array', items: [{ type: OpenApiGeneric('T') }], description: 'The items of the page' })
    items: T[];

    @OpenApiProperty({ type: 'number', description: 'The total of items' })
    total: number;
}
