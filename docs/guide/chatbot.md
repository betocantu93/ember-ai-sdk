# Chatbot

`Chat` (and `useChat`, which creates one tied to a component) makes it easy to build a conversational user
interface for your chatbot. It streams chat messages from your AI provider, manages the chat state, and
updates the UI as new messages arrive.

In short, `Chat` gives you:

- **Message streaming**: messages from the AI provider stream into the chat UI in real time.
- **Managed state**: messages, status, error and more are tracked properties.
- **Seamless integration**: render the messages however you like; the input stays in your component.

This guide builds a chatbot with real-time message streaming. See
[Chatbot Tool Usage](./chatbot-tool-usage) to add tools.

<EmberDemo name="nuxt-chat" height="340px" />

## Example

```gts
// app/components/chat.gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { DefaultChatTransport } from 'ai';
import { useChat } from 'ember-ai-sdk';

export default class ChatComponent extends Component {
  @tracked input = '';

  chat = useChat(this, {
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  });

  get disabled() {
    return this.chat.status !== 'ready';
  }

  updateInput = (event: Event) => {
    this.input = (event.target as HTMLInputElement).value;
  };

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (this.input.trim()) {
      void this.chat.sendMessage({ text: this.input });
      this.input = '';
    }
  };

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div>
        {{if (eq message.role "user") "User: " "AI: "}}
        {{#each message.parts as |part|}}
          {{#if (eq part.type "text")}}<span>{{part.text}}</span>{{/if}}
        {{/each}}
      </div>
    {{/each}}

    <form {{on "submit" this.submit}}>
      <input
        value={{this.input}}
        placeholder="Say something..."
        disabled={{this.disabled}}
        {{on "input" this.updateInput}}
      />
      <button type="submit" disabled={{this.disabled}}>Submit</button>
    </form>
  </template>
}
```

```ts
// POST /api/chat
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { openai } from '@ai-sdk/openai';

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    instructions: 'You are a helpful assistant.',
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

::: tip
UI messages have a `parts` property that holds the message parts: text, reasoning, tool calls, data,
sources, files. Render messages from `parts`. [`<MessageParts>`](./generative-user-interfaces) does that
with one component per part type.
:::

`chat.sendMessage` sends the conversation to your endpoint, and the answer streams back into
`chat.messages`. The user sees the response as soon as it is available, without waiting for the whole
answer.

Templates in these docs use Ember's built-in template keywords (`on`, `fn`, `eq`, `neq`, `not`, `or`,
available without imports from Ember 7.1). On older versions, import them from `@ember/modifier` and
`@ember/helper`.

Since Ember has no two-way binding, the input is a `@tracked` property of your component that you update
from an `input` event. `chat.messages`, `chat.status` and `chat.error` are tracked: read them in templates
and getters and they update as the answer streams in. Only the text of the part being written re-renders,
see [Rendering performance](./performance).

`new Chat(init)` works too (the Svelte and Angular API). `useChat(this, init)` creates one and stops its
request when `this` is destroyed.

## Customized UI

`Chat` also lets you manage messages from code, show the status, and change messages without user
interaction.

### Status

`chat.status` has one of these values:

- `submitted`: the message has been sent to the API and we're waiting for the response stream to start.
- `streaming`: the response is actively streaming in from the API.
- `ready`: the full response has been received and processed; a new user message can be sent.
- `error`: an error occurred during the API request.

Use `status` to show a loading spinner, show a Stop button, or disable the submit button:

```gts
get busy() {
  return this.chat.status === 'submitted' || this.chat.status === 'streaming';
}

stop = () => void this.chat.stop();

<template>
  {{! ...messages }}

  {{#if this.busy}}
    <div>
      {{#if (eq this.chat.status "submitted")}}<Spinner />{{/if}}
      <button type="button" {{on "click" this.stop}}>Stop</button>
    </div>
  {{/if}}

  <form {{on "submit" this.submit}}>
    <input value={{this.input}} disabled={{this.busy}} {{on "input" this.updateInput}} />
    <button type="submit" disabled={{this.busy}}>Submit</button>
  </form>
</template>
```

### Error state

`chat.error` holds the error thrown during the request. Use it to show an error message, disable the
submit button or show a retry button.

::: tip
Show a generic error message such as "Something went wrong." to avoid leaking information from the server.
:::

```gts
retry = () => void this.chat.regenerate();

<template>
  {{#each this.chat.messages key="id" as |message|}}
    {{! ... }}
  {{/each}}

  {{#if this.chat.error}}
    <div>An error occurred.</div>
    <button type="button" {{on "click" this.retry}}>Retry</button>
  {{/if}}

  <form {{on "submit" this.submit}}>
    <input value={{this.input}} disabled={{if this.chat.error true}} {{on "input" this.updateInput}} />
  </form>
</template>
```

See also [Error Handling](./error-handling).

### Modify messages

Sometimes you want to change existing messages, for example with a delete button on each message.
`chat.messages` is settable (the `setMessages` of React and Vue):

```gts
delete = (id: string) => {
  this.chat.messages = this.chat.messages.filter((message) => message.id !== id);
};

<template>
  {{#each this.chat.messages key="id" as |message|}}
    <div>
      {{if (eq message.role "user") "User: " "AI: "}}
      {{#each message.parts as |part|}}
        {{#if (eq part.type "text")}}<span>{{part.text}}</span>{{/if}}
      {{/each}}
      <button type="button" {{on "click" (fn this.delete message.id)}}>Delete</button>
    </div>
  {{/each}}
</template>
```

The messages you read from `chat.messages` are tracked proxies that the stream keeps patching. Treat them
as read-only and change the list by assigning `chat.messages` (messages you keep are kept as they are, so
their rows don't re-render).

### Cancellation and regeneration

To abort the response while it is still streaming, call `chat.stop()`. The fetch request is aborted,
which saves resources and improves the UX:

```gts
<template>
  <button
    type="button"
    disabled={{not (or (eq this.chat.status "streaming") (eq this.chat.status "submitted"))}}
    {{on "click" this.chat.stop}}
  >Stop</button>
</template>
```

Similarly, `chat.regenerate()` asks the AI provider to reprocess the last message and replaces the current
answer:

```gts
regenerate = () => void this.chat.regenerate();

<template>
  <button type="button" {{on "click" this.regenerate}}>Regenerate</button>
</template>
```

`stop`, `regenerate`, `sendMessage` and the other methods are arrow functions on the instance, so you can
pass them to `on` directly. Wrap them when you need to drop the event argument: `regenerate` takes an
options object, not an event.

### Throttling UI updates

By default, `Chat` publishes message updates as each chunk is processed. Unlike React, this does not
re-render the conversation: only the text node being written changes (see
[Rendering performance](./performance)). If the content of a message is expensive to render (Markdown,
syntax highlighting), you can still throttle the updates with the `throttle` option:

```ts
chat = useChat(this, {
  // publish message updates at most every 50ms:
  throttle: 50,
});
```

Stream processing and callbacks still run for every chunk, and the latest messages are always published
before the status becomes `ready` or `error`.

<EmberDemo name="use-chat-throttle" height="300px" />

### Queueing messages

::: warning
Message queueing is experimental.
:::

By default, the input is disabled while a response is in progress. With `experimental_queue`, users can
keep typing: messages sent while a response is in progress wait in `chat.experimental_queuedMessages`
and are sent one at a time after each response finishes.

```gts
chat = useChat(this, { experimental_queue: true });

sendNow = (id: string) => void this.chat.experimental_sendQueuedMessageNow(id);

<template>
  {{! messages }}

  {{#each this.chat.experimental_queuedMessages key="id" as |message|}}
    <div>
      {{#each message.parts as |part|}}{{#if (eq part.type "text")}}{{part.text}}{{/if}}{{/each}}
      <button type="button" {{on "click" (fn this.sendNow message.id)}}>Send now</button>
      <button type="button" {{on "click" (fn this.chat.experimental_removeQueuedMessage message.id)}}>Remove</button>
    </div>
  {{/each}}

  <form {{on "submit" this.submit}}>
    {{! the input stays enabled while a response is in progress }}
    <input value={{this.input}} {{on "input" this.updateInput}} />
  </form>
</template>
```

- Queued messages are sent in the order they were sent. A new message never skips the queue.
- The queue also waits while the assistant waits for the user, e.g. a tool call that needs an approval or
  a client-side tool result, and continues once the result is added. Automatic follow-ups from
  `sendAutomaticallyWhen` are sent first.
- Stopping, an error or an interrupted response pauses the queue. It resumes when the next message is sent
  or when you call `experimental_sendQueuedMessageNow`.
- Editing a message or regenerating stops the response in progress and clears the queue.
- `sendMessage` resolves once the message is queued.
- The queue lives in memory in the chat; it is lost on reload.

## Event callbacks

`Chat` takes optional callbacks for the stages of the chatbot lifecycle:

- `onFinish`: called when the assistant response is complete. The event has the response message, all
  messages, and flags for abort, disconnect and errors.
- `onError`: called when an error occurs during the request.
- `onData`: called whenever a data part is received.

```ts
chat = useChat(this, {
  onFinish: ({ message, messages, isAbort, isDisconnect, isError, finishReason }) => {
    // use the information to e.g. update other state
  },
  onError: (error) => {
    console.error('An error occurred:', error);
  },
  onData: (dataPart) => {
    console.log('Received data part from server:', dataPart);
  },
});
```

Throwing an error in `onData` aborts the processing: `onError` is called and the message is not added to
the chat. Use it to reject unexpected responses.

## Request configuration

### Custom headers, body and credentials

By default, `Chat` sends an HTTP POST request to `/api/chat` with the message list as the request body.
You can customize the request in two ways.

#### Chat-level configuration (all requests)

Configure the transport; its options apply to every request of the chat:

```ts
import { DefaultChatTransport } from 'ai';

chat = useChat(this, {
  transport: new DefaultChatTransport({
    api: '/api/custom-chat',
    headers: { Authorization: 'your_token' },
    body: { user_id: '123' },
    credentials: 'same-origin',
  }),
});
```

#### Dynamic chat-level configuration

Transport options can be functions, called for every request. Use them for tokens that are refreshed, or
for values that change at runtime, such as a service's tracked state:

```ts
chat = useChat(this, {
  transport: new DefaultChatTransport({
    api: '/api/custom-chat',
    headers: () => ({
      Authorization: `Bearer ${this.session.token}`,
      'X-User-ID': this.session.userId,
    }),
    body: () => ({
      sessionId: this.session.id,
      preferences: this.settings.preferences,
    }),
    credentials: () => 'include',
  }),
});
```

Unlike React, there is no stale closure to work around: the function reads the current value of `this`.

#### Request-level configuration (recommended)

::: tip
Request-level options take precedence over chat-level options and let you customize each request.
:::

```ts
// pass options as the second argument of sendMessage
void this.chat.sendMessage(
  { text: this.input },
  {
    headers: {
      Authorization: 'Bearer token123',
      'X-Custom-Header': 'custom-value',
    },
    body: {
      temperature: 0.7,
      max_tokens: 100,
      user_id: '123',
    },
    metadata: {
      userId: 'user123',
      sessionId: 'session456',
    },
  },
);
```

Request-level options are merged with the chat-level options.

### Custom body fields per request

Use the second argument of `sendMessage` to send information that is not part of the message list:

```gts
submit = (event: SubmitEvent) => {
  event.preventDefault();
  if (this.input.trim()) {
    void this.chat.sendMessage({ text: this.input }, { body: { customKey: 'customValue' } });
    this.input = '';
  }
};
```

Read the custom fields on the server from the request body:

```ts
export async function POST(request: Request) {
  // extract additional information ("customKey") from the body of the request:
  const { messages, customKey }: { messages: UIMessage[]; customKey: string } = await request.json();
  // ...
}
```

The [use-chat-request example](/examples/use-chat-request) sends only the last message with a custom body.

## Message metadata

You can attach metadata to messages, such as timestamps, model details and token usage:

```ts
// server: send metadata about the message
return createUIMessageStreamResponse({
  stream: toUIMessageStream({
    stream: result.stream,
    messageMetadata: ({ part }) => {
      if (part.type === 'start') {
        return { createdAt: Date.now(), model: 'gpt-4o' };
      }
      if (part.type === 'finish') {
        return { totalTokens: part.totalUsage.totalTokens };
      }
    },
  }),
});
```

```gts
const time = (ms: number) => new Date(ms).toLocaleTimeString();

<template>
  {{#each this.chat.messages key="id" as |message|}}
    <div>
      {{message.role}}:
      {{#if message.metadata.createdAt}}{{time message.metadata.createdAt}}{{/if}}
      {{#each message.parts as |part|}}
        {{#if (eq part.type "text")}}<span>{{part.text}}</span>{{/if}}
      {{/each}}
      {{#if message.metadata.totalTokens}}
        <span>{{message.metadata.totalTokens}} tokens</span>
      {{/if}}
    </div>
  {{/each}}
</template>
```

See [Message Metadata](./message-metadata) for typed metadata.

## Transport configuration

The `transport` option controls how messages are sent to your API. For example, to send only the chat id
and the last message:

```ts
chat = useChat(this, {
  id: 'my-chat',
  transport: new DefaultChatTransport({
    prepareSendMessagesRequest: ({ id, messages }) => ({
      body: { id, message: messages[messages.length - 1] },
    }),
  }),
});
```

The API route receives the custom request format:

```ts
export async function POST(request: Request) {
  const { id, message } = await request.json();

  // load existing messages and add the new one
  const messages = await loadMessages(id);
  messages.push(message);

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

### Advanced: trigger-based routing

For regeneration and other cases, route on the `trigger`:

```ts
chat = useChat(this, {
  id: 'my-chat',
  transport: new DefaultChatTransport({
    prepareSendMessagesRequest: ({ id, messages, trigger, messageId }) => {
      if (trigger === 'submit-message') {
        return { body: { trigger, id, message: messages[messages.length - 1], messageId } };
      } else if (trigger === 'regenerate-message') {
        return { body: { trigger, id, messageId } };
      }
      throw new Error(`Unsupported trigger: ${trigger}`);
    },
  }),
});
```

```ts
export async function POST(request: Request) {
  const { trigger, id, message, messageId } = await request.json();

  const chat = await readChat(id);
  let messages = chat.messages;

  if (trigger === 'submit-message') {
    messages = [...messages, message];
  } else if (trigger === 'regenerate-message') {
    // remove the messages from messageId on
    const messageIndex = messages.findIndex((m) => m.id === messageId);
    if (messageIndex !== -1) messages = messages.slice(0, messageIndex);
  }

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

See [Transport](./transport) for custom transports, `DirectChatTransport` and `WebSocketChatTransport`.

## Controlling the response stream

With `streamText` you control how error messages and usage information are sent to the client.

### Error messages

By default, the error message of a stream error is masked for security reasons: the client sees
"An error occurred.". Failed tool calls are an exception: the client receives the same error text as the
model, because the UI messages are sent back to the model on the next request (see
[Errors](./chatbot-tool-usage#errors)).

Forward error messages, or send your own, with `onError`:

```ts
return createUIMessageStreamResponse({
  stream: toUIMessageStream({
    stream: result.stream,
    onError: (error) => {
      if (error == null) return 'unknown error';
      if (typeof error === 'string') return error;
      if (error instanceof Error) return error.toString();
      return JSON.stringify(error);
    },
  }),
});
```

### Usage information

Send token usage as [message metadata](./message-metadata):

```ts
import { type LanguageModelUsage, type UIMessage } from 'ai';

// a custom message type with your own metadata (optional, for type safety)
export type MyUIMessage = UIMessage<{ totalUsage: LanguageModelUsage }>;

export async function POST(request: Request) {
  const { messages }: { messages: MyUIMessage[] } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      messageMetadata: ({ part }) => {
        // send total usage when generation is finished
        if (part.type === 'finish') return { totalUsage: part.totalUsage };
      },
    }),
  });
}
```

Pass the message type to `useChat` and the metadata is typed in templates and callbacks:

```gts
import type { MyUIMessage } from '../api/chat';

export default class ChatComponent extends Component {
  chat = useChat<MyUIMessage>(this, {
    transport: new DefaultChatTransport({ api: '/api/chat' }),
    onFinish: ({ message }) => {
      console.log(message.metadata?.totalUsage);
    },
  });

  <template>
    {{#each this.chat.messages key="id" as |m|}}
      <div class="whitespace-pre-wrap">
        {{if (eq m.role "user") "User: " "AI: "}}
        {{#each m.parts as |part|}}{{#if (eq part.type "text")}}{{part.text}}{{/if}}{{/each}}
        {{#if m.metadata.totalUsage}}
          <div>Total usage: {{m.metadata.totalUsage.totalTokens}} tokens</div>
        {{/if}}
      </div>
    {{/each}}
  </template>
}
```

### Text streams

`Chat` can read plain text streams with `TextStreamChatTransport`:

```ts
import { TextStreamChatTransport } from 'ai';

chat = useChat(this, {
  transport: new TextStreamChatTransport({ api: '/api/chat' }),
});
```

This also works with other backends that stream plain text. See [Stream Protocols](./stream-protocol).

::: info
With `TextStreamChatTransport`, tool calls, usage information and finish reasons are not available.
:::

## Reasoning

Some models, such as DeepSeek `deepseek-r1` and Anthropic Claude models with thinking, produce reasoning
tokens, typically before the answer. Forward them to the client with `sendReasoning`:

```ts
return createUIMessageStreamResponse({
  stream: toUIMessageStream({ stream: result.stream, sendReasoning: true }),
});
```

On the client, reasoning parts have a `text` property:

```gts
<template>
  {{#each this.chat.messages key="id" as |message|}}
    <div>
      {{if (eq message.role "user") "User: " "AI: "}}
      {{#each message.parts as |part|}}
        {{#if (eq part.type "text")}}
          <div>{{part.text}}</div>
        {{else if (eq part.type "reasoning")}}
          <pre>{{part.text}}</pre>
        {{/if}}
      {{/each}}
    </div>
  {{/each}}
</template>
```

Files generated during reasoning (e.g. images) arrive as `reasoning-file` parts with `mediaType` and `url`.

<EmberDemo name="reasoning" height="320px" />

## Sources

Some providers, such as Perplexity and Google, include sources in the response. Forward them with
`sendSources`:

```ts
return createUIMessageStreamResponse({
  stream: toUIMessageStream({ stream: result.stream, sendSources: true }),
});
```

There are two kinds of source parts: `source-url` for web pages and `source-document` for documents:

```gts
const hostname = (url: string) => new URL(url).hostname;

<template>
  {{#each this.chat.messages key="id" as |message|}}
    <div>
      {{if (eq message.role "user") "User: " "AI: "}}
      {{#each message.parts as |part|}}
        {{#if (eq part.type "source-url")}}
          <span>[<a href={{part.url}} target="_blank">{{if part.title part.title (hostname part.url)}}</a>]</span>
        {{else if (eq part.type "source-document")}}
          <span>[<span>{{if part.title part.title part.sourceId}}</span>]</span>
        {{/if}}
      {{/each}}
    </div>
  {{/each}}
</template>
```

<EmberDemo name="sources" height="320px" />

## Image generation

Some models, such as Google's Gemini image models, generate images. Generated images arrive as file parts:

```gts
const isImage = (part: { mediaType: string }) => part.mediaType.startsWith('image/');

<template>
  {{#each message.parts as |part|}}
    {{#if (eq part.type "text")}}
      <div>{{part.text}}</div>
    {{else if (eq part.type "file")}}
      {{#if (isImage part)}}<img src={{part.url}} alt="Generated image" />{{/if}}
    {{/if}}
  {{/each}}
</template>
```

## Attachments

`sendMessage` can send files along with a message, and file parts render on the client. There are two
ways to send files: a `FileList` from a file input, or an array of file objects.

### FileList

Pass the `FileList` of a file input. `Chat` converts the files to data URLs and sends them to the
provider.

::: info
Only `image/*` and `text/*` content types are converted to multi-modal content parts automatically. Handle
other content types yourself.
:::

```gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { useChat } from 'ember-ai-sdk';

const isImage = (part: { mediaType?: string }) => part.mediaType?.startsWith('image/');

export default class ChatWithFiles extends Component {
  chat = useChat(this);

  @tracked input = '';
  @tracked files: FileList | undefined;
  fileInput?: HTMLInputElement;

  updateInput = (event: Event) => (this.input = (event.target as HTMLInputElement).value);

  updateFiles = (event: Event) => {
    this.fileInput = event.target as HTMLInputElement;
    this.files = this.fileInput.files ?? undefined;
  };

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (this.input.trim()) {
      void this.chat.sendMessage({ text: this.input, files: this.files });
      this.input = '';
      this.files = undefined;
      if (this.fileInput) this.fileInput.value = '';
    }
  };

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div>
        <div>{{message.role}}:</div>
        {{#each message.parts as |part|}}
          {{#if (eq part.type "text")}}
            <span>{{part.text}}</span>
          {{else if (eq part.type "file")}}
            {{#if (isImage part)}}<img src={{part.url}} alt={{part.filename}} />{{/if}}
          {{/if}}
        {{/each}}
      </div>
    {{/each}}

    <form {{on "submit" this.submit}}>
      <input type="file" multiple {{on "change" this.updateFiles}} />
      <input
        value={{this.input}}
        placeholder="Send message..."
        disabled={{neq this.chat.status "ready"}}
        {{on "input" this.updateInput}}
      />
    </form>
  </template>
}
```

<EmberDemo name="use-chat-attachments" height="320px" />

### File objects

You can also send files as objects, for example pre-uploaded files or data URLs:

```ts
import type { FileUIPart } from 'ai';

files: FileUIPart[] = [
  { type: 'file', filename: 'earth.png', mediaType: 'image/png', url: 'https://example.com/earth.png' },
  { type: 'file', filename: 'moon.png', mediaType: 'image/png', url: 'data:image/png;base64,iVBORw0KGgo...' },
];

submit = (event: SubmitEvent) => {
  event.preventDefault();
  void this.chat.sendMessage({ text: this.input, files: this.files });
  this.input = '';
};
```

::: warning
Attachment URLs received from the client are untrusted input. If the server downloads them, use a guarded
fetch (`experimental_download: createDownload({ fetch })` on `streamText`); see the AI SDK's
[Secure URL Fetching](https://ai-sdk.dev/docs/advanced/secure-url-fetching).
:::

The [use-chat-attachments-append example](/examples/use-chat-attachments-append) converts the files
itself with `convertFileListToFileUIParts` and appends them as parts.

## Type inference for tools

`ai` infers tool input and output types for UI messages.

### InferUITool

`InferUITool` infers the input and output of a single tool:

```ts
import type { InferUITool } from 'ai';
import { z } from 'zod';

const weatherTool = {
  description: 'Get the current weather',
  inputSchema: z.object({ location: z.string().describe('The city and state') }),
  execute: async ({ location }: { location: string }) => `The weather in ${location} is sunny.`,
};

type WeatherUITool = InferUITool<typeof weatherTool>;
// { input: { location: string }; output: string }
```

### InferUITools

`InferUITools` infers the tools of a `ToolSet`:

```ts
import type { InferUITools, ToolSet } from 'ai';

const tools = { weather: weatherTool, calculator: calculatorTool } satisfies ToolSet;

type MyUITools = InferUITools<typeof tools>;
```

### Using inferred types

Build your message type from them and pass it to `useChat` (or `new Chat`), `createUIMessageStream`,
and [`PartComponents`](./generative-user-interfaces):

```ts
import type { InferUITools, UIDataTypes, UIMessage } from 'ai';

type MyUITools = InferUITools<typeof tools>;
export type MyUIMessage = UIMessage<never, UIDataTypes, MyUITools>;

// with useChat
chat = useChat<MyUIMessage>(this);

// with createUIMessageStream
const stream = createUIMessageStream<MyUIMessage>({ /* ... */ });
```

This gives full type safety for tool inputs and outputs on the client and the server: in templates checked
by Glint (`ember-tsc`), `part.input` and `part.output` of a `tool-weather` part are typed.
