import { MetadataFromClass } from '@axisparkjs/common';

/** The description of the channel of a `@WebSocket()` class. */
export interface AsyncApiChannelMetadata extends MetadataFromClass {
    /** A short title of the channel. */
    title?: string;
    /** A short summary of the channel. */
    summary?: string;
    /** A description of the channel, with CommonMark. */
    description?: string;
}
