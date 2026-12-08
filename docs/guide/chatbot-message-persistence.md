# Chatbot Message Persistence

Storing and loading chat messages is crucial for most chatbots. This guide shows how to implement message
persistence with `Chat` and `streamText`.

::: info
This guide does not cover authorization, error handling, or other real-world considerations. It is a
simple example of how to implement message persistence.
:::

## Starting a new chat

When the user opens the chat page without a chat id, create a new chat and redirect to a route with the
new id. In Ember, that is a route that redirects:

```ts
// app/routes/chat/new.ts
import Route from '@ember/routing/route';
import { service } from '@ember/service';
import type RouterService from '@ember/routing/router-service';

export default class ChatNewRoute extends Route {
  @service declare router: RouterService;

  async beforeModel() {
    // POST /api/chats creates a chat on the server and returns its id
    const { id } = await (await fetch('/api/chats', { method: 'POST' })).json();
    this.router.replaceWith('chat.show', id);
  }
}
```

The server's chat store creates the id. This one uses files; a real application uses a database. The
function interfaces are easy to replace:

```ts
// util/chat-store.ts (server)
import { generateId } from 'ai';
import { existsSync, mkdirSync } from 'fs';
import { writeFile } from 'fs/promises';
import path from 'path';

// treat chat ids as opaque tokens before using them in file paths
const chatIdRegex = /^[A-Za-z0-9_-]+$/;

export async function createChat(): Promise<string> {
  const id = generateId(); // generate a unique chat id
  await writeFile(getChatFile(id), '[]'); // create an empty chat file
  return id;
}

function getChatFile(id: string): string {
  if (!chatIdRegex.test(id)) throw new Error('Invalid chat ID');

  const chatDir = path.resolve(process.cwd(), '.chats');
  const chatFile = path.resolve(chatDir, `${id}.json`);

  // defense in depth: keep the resolved file inside the chat directory
  if (!chatFile.startsWith(`${chatDir}${path.sep}`)) throw new Error('Invalid chat ID');

  if (!existsSync(chatDir)) mkdirSync(chatDir, { recursive: true });
  return chatFile;
}
```

The chat id comes from the URL or the request body, so validate it as an opaque token before using it in a
file path.

## Loading an existing chat

When the user opens a chat by id, load its messages from storage:

```ts
// util/chat-store.ts (server)
import type { UIMessage } from 'ai';
import { readFile } from 'fs/promises';

export async function loadChat(id: string): Promise<UIMessage[]> {
  return JSON.parse(await readFile(getChatFile(id), 'utf8'));
}
```

An Ember app loads them in the route's `model` hook, from an endpoint that returns `loadChat(id)`:

```ts
// GET /api/chats/:id
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  return Response.json(await loadChat(params.id));
}
```

## Validating messages on the server

When processing messages that contain tool calls, custom metadata or data parts, validate them with
`validateUIMessages` before sending them to the model.

### Persisting streaming tool input

An `input-streaming` tool part includes `rawInput` while tool arguments are still arriving. Persist the
complete UI message, including this field, so a resumed stream can append later tool-input deltas to the
exact text received before the interruption.

### Validation with tools

When your messages include tool calls, validate them against your tool definitions:

```ts
// POST /api/chat
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  tool,
  toUIMessageStream,
  validateUIMessages,
} from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';
import { loadChat, saveChat } from '../util/chat-store';
import { dataSchemas, metadataSchema } from '../util/schemas';

const tools = {
  weather: tool({
    description: 'Get weather information',
    inputSchema: z.object({
      location: z.string(),
      units: z.enum(['celsius', 'fahrenheit']),
    }),
    execute: async ({ location, units }) => {
      /* tool implementation */
    },
  }),
};

export async function POST(request: Request) {
  const { message, id } = await request.json();

  // load previous messages from the database and append the new one
  const previousMessages = await loadChat(id);
  const messages = [...previousMessages, message];

  // validate the loaded messages against the tools, data part schemas and metadata schema
  const validatedMessages = await validateUIMessages({
    messages,
    tools, // ensures tool calls in messages match current schemas
    dataSchemas,
    metadataSchema,
  });

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(validatedMessages),
    tools,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      onEnd: ({ messages }) => {
        saveChat({ chatId: id, messages });
      },
    }),
  });
}
```

### Handling validation errors

Handle messages from the database that no longer match your schemas:

```ts
import { TypeValidationError, validateUIMessages } from 'ai';

let validatedMessages: MyUIMessage[];

try {
  const previousMessages = await loadMessagesFromDB(id);
  validatedMessages = await validateUIMessages({
    messages: [...previousMessages, message],
    tools,
    metadataSchema,
  });
} catch (error) {
  if (error instanceof TypeValidationError) {
    // log it, migrate or filter the messages; here: start with an empty history
    console.error('Database messages validation failed:', error);
    validatedMessages = [];
  } else {
    throw error;
  }
}
```

## Displaying the chat

The route loads the messages, and the template passes them to the chat component:

```ts
// app/routes/chat/show.ts
import Route from '@ember/routing/route';
import type { UIMessage } from 'ai';

export default class ChatShowRoute extends Route {
  async model({ id }: { id: string }) {
    const messages: UIMessage[] = await (await fetch(`/api/chats/${encodeURIComponent(id)}`)).json();
    return { id, messages };
  }
}
```

```gts
// app/templates/chat/show.gts
import type { TOC } from '@ember/component/template-only';
import type { UIMessage } from 'ai';
import Chat from '../../components/chat.gts';

const ChatShow: TOC<{ Args: { model: { id: string; messages: UIMessage[] } } }> = <template>
  {{! a new Chat per id: key the component by the id }}
  {{#each (array @model) key="id" as |chat|}}
    <Chat @id={{chat.id}} @initialMessages={{chat.messages}} />
  {{/each}}
</template>;

export default ChatShow;
```

The component creates the chat with the id and the initial messages:

```gts
// app/components/chat.gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useChat } from 'ember-ai-sdk';

const textOf = (message: UIMessage) =>
  message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('');

export default class Chat extends Component<{
  Args: { id?: string; initialMessages?: UIMessage[] };
}> {
  @tracked input = '';

  chat = useChat(this, {
    id: this.args.id, // use the provided chat id
    messages: this.args.initialMessages, // load initial messages
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  });

  updateInput = (event: Event) => (this.input = (event.target as HTMLInputElement).value);

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (this.input.trim()) {
      void this.chat.sendMessage({ text: this.input });
      this.input = '';
    }
  };

  <template>
    {{#each this.chat.messages key="id" as |m|}}
      <div>{{if (eq m.role "user") "User: " "AI: "}}{{textOf m}}</div>
    {{/each}}

    <form {{on "submit" this.submit}}>
      <input value={{this.input}} placeholder="Type a message..." {{on "input" this.updateInput}} />
      <button type="submit">Send</button>
    </form>
  </template>
}
```

`Chat` reads its options once, when it is created. The `#each ... key` block in the template creates a new
component, and with it a new `Chat`, when the id changes; transitioning between two chats of the same
route would otherwise reuse the component and keep the first chat.

<EmberDemo name="persistence" height="320px" />

## Storing messages

`Chat` sends the chat id and the messages to the backend.

::: info
The UI message format is different from the `ModelMessage` format: it is designed for display and has
fields such as `id`. Store messages in the UI message format. When loading messages with tools, metadata or
data parts from storage, validate them with `validateUIMessages` (see
[above](#validating-messages-on-the-server)).
:::

Store the messages in the `onEnd` callback of `toUIMessageStream`. It receives the complete messages,
including the new answer, as `UIMessage[]`:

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
import { saveChat } from '../util/chat-store';

export async function POST(request: Request) {
  // DefaultChatTransport sends the chat id as `id`
  const { messages, id }: { messages: UIMessage[]; id: string } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      onEnd: ({ messages }) => {
        saveChat({ chatId: id, messages });
      },
    }),
  });
}
```

`saveChat` writes the messages to the store:

```ts
// util/chat-store.ts (server)
import type { UIMessage } from 'ai';
import { writeFile } from 'fs/promises';

export async function saveChat({
  chatId,
  messages,
}: {
  chatId: string;
  messages: UIMessage[];
}): Promise<void> {
  await writeFile(getChatFile(chatId), JSON.stringify(messages, null, 2));
}
```

::: info
If you use prompt caching, store messages in a type that keeps the key order of JSON objects, such as a
Postgres `json` or `text` column. Types that reorder keys (Postgres `jsonb`, a DynamoDB map) change the
request text of tool calls and results, which causes cache misses.
:::

## Message IDs

Besides the chat id, each message has an id, which you can use to work with individual messages.

### Client-side vs server-side ID generation

By default, message ids are generated on the client:

- user message ids are generated by `Chat` on the client;
- assistant message ids are also generated by `Chat`, unless the server sends one in the stream (see below).

Without persistence, client-side ids work well. **With persistence, use ids that are stable before messages
are stored**, so they stay consistent across sessions. The server-side options below control the ids of
assistant messages. User message ids are created by `Chat` before the request is sent, so keep them when
saving incoming messages, or generate and persist your own.

### Setting up server-side ID generation

There are two ways to generate assistant message ids on the server.

#### Option 1: `generateMessageId` in `toUIMessageStream`

Control the format with [`createIdGenerator()`](https://ai-sdk.dev/docs/reference/ai-sdk-core/create-id-generator):

```ts
import { createIdGenerator, createUIMessageStreamResponse, streamText, toUIMessageStream } from 'ai';

export async function POST(request: Request) {
  // ...
  const result = streamText({
    // ...
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      // consistent server-side ids for persistence:
      generateMessageId: createIdGenerator({ prefix: 'msg', size: 16 }),
      onEnd: ({ messages }) => {
        saveChat({ chatId, messages });
      },
    }),
  });
}
```

#### Option 2: `createUIMessageStream`

Or write the `start` part yourself:

```ts
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  streamText,
  toUIMessageStream,
} from 'ai';

export async function POST(request: Request) {
  const { messages, id } = await request.json();

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      // write the start part with a server-side id
      writer.write({ type: 'start', messageId: generateId() });

      const result = streamText({
        model: openai('gpt-4o'),
        messages: await convertToModelMessages(messages),
      });

      // omit the start part of the model stream
      writer.merge(toUIMessageStream({ stream: result.stream, sendStart: false }));
    },
    originalMessages: messages,
    onEnd: ({ responseMessage }) => {
      // save your chat here
    },
  });

  return createUIMessageStreamResponse({ stream });
}
```

::: tip
Without persistence, you can still customize client-side ids:

```ts
import { createIdGenerator } from 'ai';

chat = useChat(this, {
  generateId: createIdGenerator({ prefix: 'msgc', size: 16 }),
});
```

The [use-chat-messages example](/examples/use-chat-messages) does this.
:::

## Sending only the last message

With persistence in place, you can send only the last message to the server, which reduces the amount of
data per request. Use `prepareSendMessagesRequest` on the transport:

```ts
chat = useChat(this, {
  transport: new DefaultChatTransport({
    api: '/api/chat',
    // only send the last message to the server:
    prepareSendMessagesRequest({ messages, id }) {
      return { body: { message: messages[messages.length - 1], id } };
    },
  }),
});
```

On the server, load the previous messages and append the new one. Validate them if they contain tools,
metadata or data parts:

```ts
export async function POST(request: Request) {
  // the last message from the client:
  const { message, id } = await request.json();

  // the previous messages from the store:
  const previousMessages = await loadChat(id);

  const validatedMessages = await validateUIMessages({
    messages: [...previousMessages, message],
    tools, // if using tools
    metadataSchema, // if using custom metadata
    dataSchemas, // if using custom data parts
  });

  const result = streamText({
    // ...
    messages: await convertToModelMessages(validatedMessages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: validatedMessages,
      onEnd: ({ messages }) => {
        saveChat({ chatId: id, messages });
      },
    }),
  });
}
```

## Handling client disconnects

By default, `streamText` applies backpressure to the model provider, so tokens that are not requested are
not consumed. When the client disconnects (a closed tab, a network issue), the stream from the model is
aborted and the conversation can end up broken.

With [storage](#storing-messages) in place, consume the stream on the server with `consumeStream`. It
removes the backpressure, so the result is stored even when the client has disconnected:

```ts
export async function POST(request: Request) {
  const { messages, id }: { messages: UIMessage[]; id: string } = await request.json();

  const result = streamText({
    model,
    messages: await convertToModelMessages(messages),
  });

  // consume the stream so it runs to completion and triggers onEnd,
  // even when the client response is aborted:
  result.consumeStream(); // no await

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      onEnd: ({ messages }) => {
        saveChat({ chatId: id, messages });
      },
    }),
  });
}
```

When the client reloads the page after a disconnect, the chat is restored from storage.

::: info
In production, you would also track the state of the request (in progress, complete) with the stored
messages, to cover a reload after a disconnect while the answer is still streaming. To reconnect to the
running answer, see [Chatbot Resume Streams](./chatbot-resume-streams).
:::

## Example

The [persistence example](/examples/persistence) is the Next.js end-to-end app's persistence chat, ported.
Its server route:

<<< ../../examples/ember/server/routes/persistence/route.ts
