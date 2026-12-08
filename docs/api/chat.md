# Chat / useChat

Builds a conversational user interface: streams chat messages from your AI provider, manages the chat
state, and updates the UI as new messages arrive. `Chat` is `AbstractChat` from `ai` with tracked state.

## Import

```ts
import { Chat, useChat } from 'ember-ai-sdk';
// or, without the rest of the package:
import { Chat } from 'ember-ai-sdk/chat';
import { useChat } from 'ember-ai-sdk/use';
```

## API signature

```ts
class Chat<UI_MESSAGE extends UIMessage = UIMessage> extends AbstractChat<UI_MESSAGE> {
  constructor(init?: ChatInit<UI_MESSAGE>);
}

function useChat<UI_MESSAGE extends UIMessage = UIMessage>(
  parent: object,
  init?: ChatInit<UI_MESSAGE>,
): Chat<UI_MESSAGE>;
```

`useChat(parent, init)` creates a `Chat` and registers a destructor on `parent` (a component, service,
route, or any destroyable): when `parent` is destroyed, it calls `chat.detach()`.

`UI_MESSAGE` types the messages: `UIMessage<METADATA, DATA_PARTS, TOOLS>`. It types `message.metadata`,
data parts, tool parts, `addToolOutput` and the callbacks.

### Parameters (`ChatInit`)

| Name | Type | Description |
| --- | --- | --- |
| `transport` | `ChatTransport<UI_MESSAGE>` | The transport that sends messages. Defaults to `new DefaultChatTransport()` (`POST /api/chat`). See [DefaultChatTransport options](#defaultchattransport-options). |
| `id` | `string` | A unique identifier for the chat. If not provided, a random one is generated on first access. |
| `messages` | `UI_MESSAGE[]` | Initial messages. |
| `messageMetadataSchema` | `FlexibleSchema` | Schema to validate message metadata. |
| `dataPartSchemas` | `UIDataTypesToSchemas` | Schemas to validate data parts, by data part name. |
| `generateId` | `IdGenerator` | Generates ids for messages and the chat. Defaults to the AI SDK's `generateId`. |
| `onToolCall` | `({ toolCall }) => void \| PromiseLike<void>` | Called when a tool call is received, for client-side tools that run automatically. Call `addToolOutput` (without `await`) to provide the result. |
| `sendAutomaticallyWhen` | `({ messages }) => boolean \| PromiseLike<boolean>` | Called when a stream finishes or a tool output/approval is added; returning `true` resubmits the messages. See `lastAssistantMessageIsCompleteWithToolCalls` and `lastAssistantMessageIsCompleteWithApprovalResponses`. |
| `experimental_queue` | `boolean` | Experimental. Queue messages sent while a response is in progress (or while the assistant waits for a tool result or approval) and send them one at a time. Defaults to `false`. |
| `onFinish` | `(options: OnFinishOptions) => void` | Called when the assistant response has finished streaming. |
| `onError` | `(error: Error) => void` | Called when an error occurs. |
| `onData` | `(dataPart: DataUIPart) => void` | Called when a data part is received, including transient ones. Throwing aborts the processing. |
| `throttle` | `number` | Throttle wait time in ms for publishing message updates to `chat.messages`. The first update renders at once, later ones are coalesced, and the final message is published before the status becomes `ready` or `error`. Stream processing and callbacks still run for every chunk. Defaults to `undefined` (no throttle). |
| `resume` | `boolean` | Reconnect to an active stream of this chat right after creation (calls `resumeStream()` in a microtask). Defaults to `false`. |
| `experimental_throttle` | `number` | Deprecated alias of `throttle` (React's name). |

`OnFinishOptions`:

| Name | Type | Description |
| --- | --- | --- |
| `message` | `UI_MESSAGE` | The response message. |
| `messages` | `UI_MESSAGE[]` | All messages, including the response. |
| `isAbort` | `boolean` | True when the request was aborted by the client. |
| `isDisconnect` | `boolean` | True when the server disconnected, e.g. because of a network error. |
| `isError` | `boolean` | True when errors during streaming stopped the response early. |
| `finishReason` | `'stop' \| 'length' \| 'content-filter' \| 'tool-calls' \| 'error' \| 'interrupted' \| 'other' \| undefined` | Why the model finished generating. |

`resume: true` (React's option) calls [`resumeStream()`](#methods) in a microtask after the chat is
created. `experimental_throttle` (React's name) is an alias of `throttle`. React's `chat` option (use an existing `Chat`) does not exist: share the instance.

### DefaultChatTransport options

`new DefaultChatTransport(options)` from `ai`:

| Name | Type | Description |
| --- | --- | --- |
| `api` | `string` | The endpoint. Defaults to `'/api/chat'`. |
| `credentials` | `RequestCredentials \| () => RequestCredentials` | The fetch credentials mode. |
| `headers` | `Record<string, string> \| Headers \| () => ...` | HTTP headers sent with each request. |
| `body` | `object \| () => object` | Extra body fields sent with each request. |
| `fetch` | `FetchFunction` | Custom fetch, e.g. a middleware or a test double. |
| `prepareSendMessagesRequest` | `(options) => { body, headers?, credentials?, api? }` | Builds the request for `sendMessages`. `options`: `id`, `messages`, `requestMetadata`, `body`, `credentials`, `headers`, `api`, `trigger` (`'submit-message' \| 'regenerate-message'`), `messageId`. |
| `prepareReconnectToStreamRequest` | `(options) => { headers?, credentials?, api? }` | Builds the request for `reconnectToStream`. `options`: `id`, `requestMetadata`, `body`, `credentials`, `headers`, `api`. Default URL: `/api/chat/{id}/stream`. |
| `resumeStreamIsReplay` | `boolean` | Whether resumed streams replay the response from the start. Defaults to `true`. |

Other transports: `TextStreamChatTransport` (plain text), `DirectChatTransport` (an in-process agent),
`WebSocketChatTransport`. See [Transport](/guide/transport).

## Properties

All state properties are tracked.

| Name | Type | Description |
| --- | --- | --- |
| `id` | `string` | The id of the chat. |
| `messages` | `UI_MESSAGE[]` | The messages, as tracked proxies patched in place while streaming. Settable: assign a new array to change the messages without a request (React's `setMessages`). Treat the messages as read-only. |
| `status` | `'submitted' \| 'streaming' \| 'ready' \| 'error'` | `submitted`: request sent, waiting for the stream. `streaming`: receiving the response. `ready`: idle. `error`: the request failed. |
| `error` | `Error \| undefined` | The error, if one occurred. |
| `lastMessage` | `UI_MESSAGE \| undefined` | The last message. |
| `experimental_queuedMessages` | `UI_MESSAGE[]` | Experimental. Messages waiting to be sent when `experimental_queue` is enabled, in order. |
| `generateId` | `IdGenerator` | The id generator of the chat. |

Each message has:

| Name | Type | Description |
| --- | --- | --- |
| `id` | `string` | A unique identifier. |
| `role` | `'system' \| 'user' \| 'assistant'` | The role. |
| `parts` | `UIMessagePart[]` | The parts: text, reasoning, tool, data, source, file, step-start. Render from these, e.g. with [`<MessageParts>`](./message-parts). |
| `metadata` | `METADATA \| undefined` | The metadata. |

## Methods

All methods are arrow functions on the instance, so they can be passed to `on` and `fn` unbound.

| Name | Type | Description |
| --- | --- | --- |
| `sendMessage` | `(message?: { text: string; files?: FileList \| FileUIPart[]; metadata?; messageId?: string } \| CreateUIMessage, options?: ChatRequestOptions) => Promise<void>` | Sends a new message and requests the response. With `messageId`, replaces that message (editing). Without a message, resubmits the current messages (e.g. after adding tool outputs). |
| `regenerate` | `(options?: { messageId?: string } & ChatRequestOptions) => Promise<void>` | Regenerates the last assistant message, or the one with `messageId`. |
| `stop` | `() => Promise<void>` | Aborts the current request and keeps the generated tokens. |
| `resumeStream` | `(options?: ChatRequestOptions) => Promise<void>` | Reconnects to an active stream of this chat (`transport.reconnectToStream`). |
| `clearError` | `() => void` | Clears the error and sets the status to `ready`. |
| `addToolOutput` | `(options: { tool; toolCallId; output } \| { tool; toolCallId; state: 'output-error'; errorText }) => void \| PromiseLike<void>` | Adds a tool result. May trigger `sendAutomaticallyWhen`. |
| `addToolApprovalResponse` | `(options: { id: string; approved: boolean; reason?: string; options?: ChatRequestOptions }) => void \| PromiseLike<void>` | Responds to a tool approval request; `id` is `part.approval.id`. May trigger `sendAutomaticallyWhen`. |
| `addToolResult` | same as `addToolOutput` | Deprecated. Use `addToolOutput`. |
| `experimental_removeQueuedMessage` | `(id: string) => void` | Experimental. Removes a queued message. |
| `experimental_sendQueuedMessageNow` | `(id: string) => Promise<void>` | Experimental. Stops the response in progress and sends the queued message next. |
| `detach` | `() => void` | Stops publishing UI updates and aborts the active request, without closing the transport. Called by `useChat` when its parent is destroyed. |
| `dispose` | `() => Promise<void>` | Stops active work, stops UI updates and closes the transport (`transport.close()`). |

`ChatRequestOptions`:

| Name | Type | Description |
| --- | --- | --- |
| `headers` | `Record<string, string> \| Headers` | Additional headers for this request. |
| `body` | `object` | Additional body fields for this request. |
| `metadata` | `unknown` | Request metadata, passed to the transport (`requestMetadata`). |

## Examples

```gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { DefaultChatTransport } from 'ai';
import { MessageParts, useChat } from 'ember-ai-sdk';

export default class ChatComponent extends Component {
  @tracked input = '';

  chat = useChat(this, {
    transport: new DefaultChatTransport({ api: '/api/chat' }),
    onError: (error) => console.error(error),
  });

  updateInput = (event: Event) => (this.input = (event.target as HTMLInputElement).value);

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div>{{message.role}}: <MessageParts @message={{message}} /></div>
    {{/each}}

    {{#if (eq this.chat.status "streaming")}}
      <button type="button" {{on "click" this.chat.stop}}>Stop</button>
    {{/if}}

    <form {{on "submit" this.submit}}>
      <input value={{this.input}} {{on "input" this.updateInput}} />
    </form>
  </template>
}
```

## EmberChatState

`EmberChatState<UI_MESSAGE>` implements `ChatState` from `ai` (DESIGN.md section 3; see
[Rendering performance](/guide/performance)). `Chat` creates one; it is exported for building your own
`AbstractChat` subclass on the same reconciler:

```ts
new EmberChatState<UI_MESSAGE>(messages?: UI_MESSAGE[], throttleWaitMs?: number)
```

| Member | Description |
| --- | --- |
| `published` | Tracked: the reactive view of the messages (what `chat.messages` returns). |
| `messages` | The plain messages that `AbstractChat` reads and writes. |
| `status`, `error`, `experimental_queuedMessages` | Tracked chat state. |
| `pushMessage`, `popMessage`, `replaceMessage`, `snapshot` | The `ChatState` interface; updates are reconciled into `published`. |
| `synced` | Whether `published` has every update (false while a throttled update waits). |
| `flush()` | Publishes pending throttled updates now. |
| `dispose()` | Stops publishing. |

## Learn more

- [Chatbot](/guide/chatbot)
- [Chatbot Tool Usage](/guide/chatbot-tool-usage)
- [Generative User Interfaces](/guide/generative-user-interfaces)
- [UIMessage](https://ai-sdk.dev/docs/reference/ai-sdk-core/ui-message)
