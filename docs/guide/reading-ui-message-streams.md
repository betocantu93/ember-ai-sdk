# Reading UI Message Streams

`UIMessage` streams are useful outside of chats: in terminal UIs, for custom stream processing on the
client, or in a component that shows one streamed answer without a `Chat`.

`readUIMessageStream` turns a stream of `UIMessageChunk` objects into an `AsyncIterableStream` of
`UIMessage` objects, so you can process messages while they are built.

## Basic usage

```ts
import { readUIMessageStream, streamText, toUIMessageStream } from 'ai';
import { openai } from '@ai-sdk/openai';

async function main() {
  const result = streamText({
    model: openai('gpt-4o'),
    prompt: 'Write a short story about a robot.',
  });

  for await (const uiMessage of readUIMessageStream({
    stream: toUIMessageStream({ stream: result.stream }),
  })) {
    console.log('Current message state:', uiMessage);
  }
}
```

## Tool calls integration

Handle streaming responses that include tool calls:

```ts
import { readUIMessageStream, streamText, toUIMessageStream, tool } from 'ai';
import { z } from 'zod';

async function handleToolCalls() {
  const result = streamText({
    model: openai('gpt-4o'),
    tools: {
      weather: tool({
        description: 'Get the weather in a location',
        inputSchema: z.object({
          location: z.string().describe('The location to get the weather for'),
        }),
        execute: ({ location }) => ({
          location,
          temperature: 72 + Math.floor(Math.random() * 21) - 10,
        }),
      }),
    },
    prompt: 'What is the weather in Tokyo?',
  });

  for await (const uiMessage of readUIMessageStream({
    stream: toUIMessageStream({ stream: result.stream }),
  })) {
    for (const part of uiMessage.parts) {
      switch (part.type) {
        case 'text':
          console.log('Text:', part.text);
          break;
        case 'tool-weather':
          console.log('Tool', part.state, part.input, part.output);
          break;
      }
    }
  }
}
```

## Resuming conversations

Continue a previous message state:

```ts
import { readUIMessageStream, streamText, toUIMessageStream, type UIMessage } from 'ai';

async function resumeConversation(lastMessage: UIMessage) {
  const result = streamText({
    model: openai('gpt-4o'),
    messages: [{ role: 'user', content: 'Continue our previous conversation.' }],
  });

  // resume from the last message
  for await (const uiMessage of readUIMessageStream({
    stream: toUIMessageStream({ stream: result.stream }),
    message: lastMessage,
  })) {
    console.log('Resumed message:', uiMessage);
  }
}
```

## In a component

`readUIMessageStream` yields a new snapshot for every chunk. To render one streamed message in Ember
without a `Chat`, store the latest snapshot in a tracked property and render it with
[`<MessageParts>`](./generative-user-interfaces):

```gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import type Owner from '@ember/owner';
import { isDestroying } from '@ember/destroyable';
import { parseJsonEventStream, readUIMessageStream, uiMessageChunkSchema, type UIMessage } from 'ai';
import { MessageParts } from 'ember-ai-sdk';

export default class StreamedAnswer extends Component<{ Args: { url: string } }> {
  @tracked message: UIMessage | undefined;

  constructor(owner: Owner, args: { url: string }) {
    super(owner, args);
    void this.read();
  }

  async read() {
    const response = await fetch(this.args.url, { method: 'POST' });
    const chunks = parseJsonEventStream({ stream: response.body!, schema: uiMessageChunkSchema }).pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          if (!chunk.success) throw chunk.error;
          controller.enqueue(chunk.value);
        },
      }),
    );

    for await (const message of readUIMessageStream({ stream: chunks })) {
      if (isDestroying(this)) break;
      this.message = message;
    }
  }

  <template>
    {{#if this.message}}<MessageParts @message={{this.message}} />{{/if}}
  </template>
}
```

Each snapshot is a new object, so this re-renders the whole message on every chunk. That is fine for one
message; for a conversation, use `Chat`, which patches its tracked messages in place (see
[Rendering performance](./performance)).
