import { ClassType, Generator, Metadata, MetadataKeys } from '@axisparkjs/common';
import { ClassRegistry, Inject, Injectable } from '@axisparkjs/di';
import { ParameterMetadata } from '@axisparkjs/engine';
import { WebSocketEventMetadata, WebSocketMetadata, WebSocketParameter } from '@axisparkjs/websocket';
import { ASYNCAPI_OPTIONS } from '../di/tokens';
import { AsyncApiChannelMetadata } from '../metadata/asyncapi-channel-metadata';
import { AsyncApiMessageDescription, AsyncApiMessageMetadata, AsyncApiSendMetadata } from '../metadata/asyncapi-message-metadata';
import { AsyncApiPluginOptions } from '../plugin/asyncapi-plugin-options';
import { AsyncApiPayload } from '../types/asyncapi-payload';
import { AsyncApiDocumentDefinition } from './asyncapi-document-definition';
import { AsyncApiSchemaGenerator } from './asyncapi-schema-generator';

type JsonObject = Record<string, any>;

/* The lifecycle event of the connections, which the clients do not send. */
const CONNECTION_EVENT = 'connection';

/**
 * Generates an AsyncAPI 3.0 document from the `@WebSocket()` classes: a channel for each namespace, a `receive` operation for each
 * `@WebSocketEvent()` handler (with its acknowledgement as the reply) and a `send` operation for each `@AsyncApiSend()` message.
 */
@Injectable()
export class AsyncApiDocumentGenerator implements Generator<AsyncApiDocumentDefinition> {
    constructor(@Inject(ASYNCAPI_OPTIONS) private readonly options: AsyncApiPluginOptions) {}

    /**
     * Generates the document from the `@WebSocket()` classes of the application.
     * @param websockets The classes to document. Defaults to every registered `@WebSocket()` class.
     * @returns The AsyncAPI document.
     */
    public generate(websockets: ClassType[] = ClassRegistry.getWithMetadata(MetadataKeys.WEBSOCKET)): AsyncApiDocumentDefinition {
        const schemaGenerator = new AsyncApiSchemaGenerator();
        const channels: JsonObject = {};
        const operations: JsonObject = {};
        const messages: JsonObject = {};

        for (const websocket of websockets) {
            const namespace = this.normalizeNamespace(Metadata.get<WebSocketMetadata>(MetadataKeys.WEBSOCKET, websocket)?.namespace ?? '');
            const channelId = this.channelId(namespace);
            const channel = (channels[channelId] ??= { address: namespace, messages: {} });
            Object.assign(channel, this.channelDescription(websocket));
            const addMessage = (id: string, message: JsonObject) => {
                const key = `${channelId}.${id}`;
                messages[key] = message;
                channel.messages[id] = { $ref: `#/components/messages/${key}` };
                return { $ref: `#/channels/${channelId}/messages/${id}` };
            };

            const received = new Set<string>();
            for (const event of Metadata.get<WebSocketEventMetadata[]>(MetadataKeys.WEBSOCKET_EVENT, websocket) ?? []) {
                if (event.event === CONNECTION_EVENT) continue;
                const metadata = Metadata.get<AsyncApiMessageMetadata>(MetadataKeys.ASYNCAPI_MESSAGE, websocket, event.propertyKey);
                const id = this.id(typeof event.event === 'string' ? event.event : event.event.source);
                received.add(id);
                const payload = metadata?.payload ?? this.dataType(websocket, event.propertyKey);
                const message = addMessage(id, this.message(this.eventName(event.event), payload, schemaGenerator, metadata, event.event));
                const reply =
                    metadata?.reply === undefined
                        ? undefined
                        : addMessage(
                              `${id}.reply`,
                              this.message(`${this.eventName(event.event)} reply`, metadata.reply, schemaGenerator, {
                                  summary: 'The acknowledgement of the message.'
                              })
                          );

                operations[`receive.${channelId}.${id}`] = this.compact({
                    action: 'receive',
                    channel: { $ref: `#/channels/${channelId}` },
                    summary: metadata?.summary,
                    messages: [message],
                    reply: reply ? { channel: { $ref: `#/channels/${channelId}` }, messages: [reply] } : undefined
                });
            }

            for (const send of this.sends(websocket)) {
                const base = this.id(send.event);
                // An event that the clients also send keeps the same name, with a different message id.
                const id = received.has(base) ? `${base}.send` : base;
                const message = addMessage(id, this.message(send.event, send.payload, schemaGenerator, send));
                operations[`send.${channelId}.${id}`] = this.compact({
                    action: 'send',
                    channel: { $ref: `#/channels/${channelId}` },
                    summary: send.summary,
                    messages: [message]
                });
            }
        }

        return new AsyncApiDocumentDefinition(
            this.compact({
                asyncapi: '3.0.0',
                info: this.options.info,
                defaultContentType: this.options.defaultContentType ?? 'application/json',
                servers: this.options.servers,
                channels,
                operations,
                components: this.compact({ messages: Object.keys(messages).length > 0 ? messages : undefined, schemas: schemaGenerator.schemas() })
            })
        );
    }

    // The sent messages of a class, one per event: the descriptions of the same event are merged.
    private sends(websocket: ClassType): AsyncApiSendMetadata[] {
        const sends = new Map<string, AsyncApiSendMetadata>();
        for (const send of Metadata.get<AsyncApiSendMetadata[]>(MetadataKeys.ASYNCAPI_SEND, websocket, undefined, false) ?? []) {
            sends.set(send.event, { ...sends.get(send.event), ...this.compact(send) } as AsyncApiSendMetadata);
        }
        return [...sends.values()];
    }

    private message(
        name: string,
        payload: AsyncApiPayload | ClassType | undefined,
        schemaGenerator: AsyncApiSchemaGenerator,
        description?: AsyncApiMessageDescription,
        event?: string | RegExp
    ): JsonObject {
        return this.compact({
            name,
            title: description?.title,
            summary: description?.summary,
            description: description?.description ?? (event instanceof RegExp ? `Any event that matches ${event}.` : undefined),
            deprecated: description?.deprecated,
            payload: payload === undefined ? undefined : schemaGenerator.payload(payload)
        });
    }

    // The type of the `@WsData()` parameter, when TypeScript reflects one.
    private dataType(websocket: ClassType, propertyKey: string | symbol): ClassType | undefined {
        const parameters = Metadata.get<ParameterMetadata[]>(MetadataKeys.PARAMETER, websocket, propertyKey) ?? [];
        const data = parameters.find((parameter) => parameter.parameter === WebSocketParameter.Data);
        if (!data) return undefined;
        const types = Metadata.get<unknown[]>(MetadataKeys.DESIGN_PARAM_TYPES, websocket.prototype, propertyKey, false);
        const type = types?.[data.parameterIndex];
        return typeof type === 'function' ? (type as ClassType) : undefined;
    }

    private channelDescription(websocket: ClassType): JsonObject {
        const metadata = Metadata.get<AsyncApiChannelMetadata>(MetadataKeys.ASYNCAPI_CHANNEL, websocket);
        return metadata ? this.compact({ title: metadata.title, summary: metadata.summary, description: metadata.description }) : {};
    }

    private normalizeNamespace(namespace: string): string {
        return namespace.startsWith('/') ? namespace : `/${namespace}`;
    }

    private channelId(namespace: string): string {
        return namespace === '/' ? 'root' : this.id(namespace.slice(1));
    }

    private eventName(event: string | RegExp): string {
        return typeof event === 'string' ? event : event.toString();
    }

    // The keys of the components accept letters, digits, dots, hyphens and underscores.
    private id(value: string): string {
        return value.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'message';
    }

    private compact(object: JsonObject): JsonObject {
        return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
    }
}
