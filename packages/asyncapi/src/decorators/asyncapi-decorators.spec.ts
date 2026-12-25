import { Metadata, MetadataKeys } from '@axisparkjs/common';
import { AsyncApiChannel } from './asyncapi-channel';
import { AsyncApiMessage } from './asyncapi-message';
import { AsyncApiSend } from './asyncapi-send';

describe('AsyncAPI decorators', () => {
    it('should define the channel metadata', () => {
        @AsyncApiChannel({ title: 'Chat' })
        class Chat {}

        expect(Metadata.get(MetadataKeys.ASYNCAPI_CHANNEL, Chat)).toEqual({ title: 'Chat', target: Chat });
    });

    it('should define the message metadata of a handler, empty by default', () => {
        class Chat {
            @AsyncApiMessage({ payload: 'string', reply: 'number' })
            send() {}

            @AsyncApiMessage()
            exit() {}
        }

        expect(Metadata.get(MetadataKeys.ASYNCAPI_MESSAGE, Chat, 'send')).toEqual({ payload: 'string', reply: 'number', target: Chat, propertyKey: 'send' });
        expect(Metadata.get(MetadataKeys.ASYNCAPI_MESSAGE, Chat, 'exit')).toEqual({ target: Chat, propertyKey: 'exit' });
    });

    it('should collect the sent messages of the class and its handlers, without changing the parent class', () => {
        @AsyncApiSend('welcome')
        class Chat {
            @AsyncApiSend('message', { payload: 'string' })
            send() {}
        }

        @AsyncApiSend('bye')
        class ChildChat extends Chat {}

        expect(Metadata.get(MetadataKeys.ASYNCAPI_SEND, Chat)).toEqual([
            { target: Chat, event: 'message', payload: 'string' },
            { target: Chat, event: 'welcome' }
        ]);
        expect(Metadata.get<unknown[]>(MetadataKeys.ASYNCAPI_SEND, ChildChat)).toHaveLength(3);
        expect(Metadata.get<unknown[]>(MetadataKeys.ASYNCAPI_SEND, Chat)).toHaveLength(2);
    });
});
