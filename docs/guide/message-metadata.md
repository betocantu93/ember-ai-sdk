# Message Metadata

Message metadata attaches custom information to a message as a whole: timestamps, model information,
token usage, user context and other message-level data.

## Overview

Metadata differs from [data parts](./streaming-data): it belongs to the message, not to its content. Data
parts are for dynamic content that forms part of the message; metadata is information about the message.

## Getting started

An example that tracks timestamps and model information.

### Defining metadata types

Define the metadata type (and a schema, to validate it at runtime):

```ts
// app/ai/types.ts
import type { UIMessage } from 'ai';
import { z } from 'zod';

export const messageMetadataSchema = z.object({
  createdAt: z.number().optional(),
  model: z.string().optional(),
  totalTokens: z.number().optional(),
});

export type MessageMetadata = z.infer<typeof messageMetadataSchema>;

// a typed UIMessage
export type MyUIMessage = UIMessage<MessageMetadata>;
```

### Sending metadata from the server

Use the `messageMetadata` callback of `toUIMessageStream` to send metadata at different stages of the
stream:

```ts
// POST /api/chat
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
} from 'ai';
import { openai } from '@ai-sdk/openai';
import type { MyUIMessage } from '../app/ai/types';

export async function POST(request: Request) {
  const { messages }: { messages: MyUIMessage[] } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages, // pass this in for type-safe return objects
      messageMetadata: ({ part }) => {
        // send metadata when streaming starts
        if (part.type === 'start') {
          return { createdAt: Date.now(), model: 'gpt-4o' };
        }
        // send additional metadata when streaming completes
        if (part.type === 'finish') {
          return { totalTokens: part.totalUsage.totalTokens };
        }
      },
    }),
  });
}
```

::: tip
For a type-safe `messageMetadata` return value, pass `originalMessages` typed with your UI message type.
:::

Metadata from the `start`, `message-metadata` and `finish` parts is merged into `message.metadata`.

### Accessing metadata on the client

Read it from `message.metadata`. With `useChat<MyUIMessage>`, it is typed in templates and callbacks:

```gts
// app/components/chat.gts
import Component from '@glimmer/component';
import { DefaultChatTransport } from 'ai';
import { useChat } from 'ember-ai-sdk';
import { messageMetadataSchema, type MyUIMessage } from '../ai/types';

const time = (ms: number) => new Date(ms).toLocaleTimeString();

export default class Chat extends Component {
  chat = useChat<MyUIMessage>(this, {
    transport: new DefaultChatTransport({ api: '/api/chat' }),
    // optional: validate the metadata at runtime
    messageMetadataSchema,
  });

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div>
        <div>
          {{if (eq message.role "user") "User: " "AI: "}}
          {{#if message.metadata.createdAt}}
            <span class="text-sm text-gray-500">{{time message.metadata.createdAt}}</span>
          {{/if}}
        </div>

        {{#each message.parts as |part|}}
          {{#if (eq part.type "text")}}<div>{{part.text}}</div>{{/if}}
        {{/each}}

        {{#if message.metadata.totalTokens}}
          <div class="text-xs text-gray-400">{{message.metadata.totalTokens}} tokens</div>
        {{/if}}
      </div>
    {{/each}}
  </template>
}
```

`message.metadata` is tracked like the rest of the message: when the `finish` part adds `totalTokens`,
only the places that read the metadata re-render.

Part components rendered by [`<MessageParts>`](./generative-user-interfaces) get the message as
`@message`, so they can read `@message.metadata` too.

::: info
For data that changes during generation, use [data parts](./streaming-data) instead.
:::

## Common use cases

Message metadata is ideal for:

- **timestamps**: when messages were created or completed;
- **model information**: which model was used;
- **token usage**: track costs and usage limits;
- **user context**: user ids, session information;
- **performance metrics**: generation time, time to first token;
- **quality indicators**: finish reason, confidence scores.

## See also

- [Chatbot](./chatbot#message-metadata): message metadata in a chatbot
- [Streaming Custom Data](./streaming-data#message-metadata-vs-data-parts): metadata vs data parts
- [UIMessage reference](https://ai-sdk.dev/docs/reference/ai-sdk-core/ui-message): the complete `UIMessage` type
