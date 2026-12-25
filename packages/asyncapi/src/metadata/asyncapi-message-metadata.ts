import { MetadataFromMethod } from '@axisparkjs/common';
import { AsyncApiPayload } from '../types/asyncapi-payload';

/** The description of a message, shared by the messages that the application receives and sends. */
export interface AsyncApiMessageDescription {
    /** The type of the data of the message. */
    payload?: AsyncApiPayload;
    /** A short title of the message. */
    title?: string;
    /** A short summary of the message. */
    summary?: string;
    /** A description of the message, with CommonMark. */
    description?: string;
    /** Whether the message is deprecated. */
    deprecated?: boolean;
}

/** The description of the message that a `@WebSocketEvent()` handler receives, and of its acknowledgement. */
export interface AsyncApiMessageMetadata extends MetadataFromMethod, AsyncApiMessageDescription {
    /** The type of the data of the acknowledgement: the value that the handler returns. */
    reply?: AsyncApiPayload;
}

/** A message that the application sends to the clients of a channel, such as a broadcast. */
export interface AsyncApiSendMetadata extends AsyncApiMessageDescription {
    /** The class of the channel. */
    target: object;
    /** The name of the event. */
    event: string;
}
