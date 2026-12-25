import { OpenApiProperty, OpenApiSchema } from '@axisparkjs/openapi';

// The same decorators document the HTTP bodies with @axisparkjs/openapi and the messages with @axisparkjs/asyncapi.
@OpenApiSchema({ description: 'A message to send to the room' })
export class SendMessage {
    @OpenApiProperty({ type: 'string', required: true, minLength: 1, maxLength: 500, description: 'The text of the message' })
    text: string;
}

@OpenApiSchema({ description: 'A message of the room' })
export class ChatMessage {
    @OpenApiProperty({ type: 'string', required: true, description: 'The id of the connection that sent the message' })
    from: string;

    @OpenApiProperty({ type: 'string', required: true })
    text: string;
}

@OpenApiSchema({ description: 'The greeting of a new connection' })
export class Welcome {
    @OpenApiProperty({ type: 'string', required: true, description: 'The id of the connection' })
    id: string;
}
