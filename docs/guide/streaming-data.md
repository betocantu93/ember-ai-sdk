# Streaming Custom Data

It is often useful to send data alongside the model's response: status information, the ids of messages
after storing them, or references to content the model refers to.

The AI SDK has helpers to stream additional data to the client and attach it to the `parts` of the
`UIMessage`:

- `createUIMessageStream`: creates a data stream;
- `createUIMessageStreamResponse`: creates a response that streams the data;
- `pipeUIMessageStreamToResponse`: pipes a data stream to a Node.js server response.

The data is streamed as part of the response, with Server-Sent Events.

## Setting up type-safe data streaming

Define your message type with the types of your data parts:

```ts
// ai/types.ts
import type { UIMessage } from 'ai';

export type MyUIMessage = UIMessage<
  never, // metadata type
  {
    weather: {
      city: string;
      weather?: string;
      status: 'loading' | 'success';
    };
    notification: {
      message: string;
      level: 'info' | 'warning' | 'error';
    };
  } // data parts type
>;
```

## Streaming data from the server

In the route handler, create a `UIMessageStream` and pass it to `createUIMessageStreamResponse`:

```ts
// POST /api/chat
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
} from 'ai';
import { openai } from '@ai-sdk/openai';
import type { MyUIMessage } from '../ai/types';

export async function POST(request: Request) {
  const { messages } = await request.json();

  const stream = createUIMessageStream<MyUIMessage>({
    execute: async ({ writer }) => {
      // 1. start the assistant message before writing any message parts
      writer.write({ type: 'start' });

      // 2. send an initial status (transient: not added to the message history)
      writer.write({
        type: 'data-notification',
        data: { message: 'Processing your request...', level: 'info' },
        transient: true,
      });

      // 3. send sources (useful for RAG)
      writer.write({
        type: 'source',
        value: {
          type: 'source',
          sourceType: 'url',
          id: 'source-1',
          url: 'https://weather.com',
          title: 'Weather Data Source',
        },
      });

      // 4. send a data part with a loading state
      writer.write({
        type: 'data-weather',
        id: 'weather-1',
        data: { city: 'San Francisco', status: 'loading' },
      });

      const result = streamText({
        model: openai('gpt-4o'),
        messages: await convertToModelMessages(messages),
        onEnd() {
          // 5. update the same data part (reconciliation)
          writer.write({
            type: 'data-weather',
            id: 'weather-1', // same id = update the existing part
            data: { city: 'San Francisco', weather: 'sunny', status: 'success' },
          });

          // 6. send a completion notification (transient)
          writer.write({
            type: 'data-notification',
            data: { message: 'Request completed', level: 'info' },
            transient: true,
          });
        },
      });

      writer.merge(toUIMessageStream({ stream: result.stream, sendStart: false }));
    },
  });

  return createUIMessageStreamResponse({ stream });
}
```

::: info
You can also send data from custom backends, e.g. Python / FastAPI, with the
[UI message stream protocol](./stream-protocol#data-stream-protocol).
:::

## Types of streamable data

### Data parts (persistent)

Regular data parts are added to the message history and appear in `message.parts`:

```ts
writer.write({
  type: 'data-weather',
  id: 'weather-1', // optional: enables reconciliation
  data: { city: 'San Francisco', status: 'loading' },
});
```

### Sources

Sources show which documents or URLs a RAG answer refers to:

```ts
writer.write({
  type: 'source',
  value: {
    type: 'source',
    sourceType: 'url',
    id: 'source-1',
    url: 'https://example.com',
    title: 'Example Source',
  },
});
```

### Transient data parts (ephemeral)

Transient parts are sent to the client but not added to the message history. They are only available in
the `onData` callback:

```ts
// server
writer.write({
  type: 'data-notification',
  data: { message: 'Processing...', level: 'info' },
  transient: true, // won't be added to the message history
});
```

```ts
// client
@tracked notification: { message: string; level: string } | undefined;

chat = useChat<MyUIMessage>(this, {
  onData: ({ data, type }) => {
    if (type === 'data-notification') {
      this.notification = { message: data.message, level: data.level };
    }
  },
});
```

## Data part reconciliation

When you write a data part with an `id` that was written before, the client updates that part instead of
adding one. This enables:

- **collaborative artifacts**: update code, documents or designs in real time;
- **progressive data loading**: loading states that turn into results;
- **live status updates**: progress bars, counters, status indicators;
- **interactive components**: UI elements that evolve with the conversation.

Reconciliation is automatic: use the same `id`. In Ember it is also cheap: the part keeps its identity,
only its changed `data` is written, and the component rendering it stays mounted and re-renders that field
(see [Rendering performance](./performance)).

## Processing data on the client

### The onData callback

`onData` receives every data part as it arrives, including transient ones:

```ts
import { DefaultChatTransport } from 'ai';
import { useChat } from 'ember-ai-sdk';
import type { MyUIMessage } from '../ai/types';

chat = useChat<MyUIMessage>(this, {
  transport: new DefaultChatTransport({ api: '/api/chat' }),
  onData: (dataPart) => {
    // handle all data parts as they arrive (including transient parts)
    console.log('Received data part:', dataPart);

    if (dataPart.type === 'data-weather') {
      console.log('Weather update:', dataPart.data);
    }

    // transient notifications are ONLY available here, not in message.parts
    if (dataPart.type === 'data-notification') {
      this.toasts.show(dataPart.data.message, dataPart.data.level);
    }
  },
});
```

**Important:** transient data parts are **only** available in `onData`. They are not in `message.parts`.

To validate data parts at runtime, pass `dataPartSchemas` (one schema per data part name) to `useChat`.

### Rendering persistent data parts

Render data parts with a component per data type through [`<MessageParts>`](./generative-user-interfaces).
`PartSignature<MyUIMessage, 'data-weather'>` types `@part.data`:

```gts
import type { TOC } from '@ember/component/template-only';
import type { PartComponents, PartSignature } from 'ember-ai-sdk';
import type { MyUIMessage } from '../ai/types';

const WeatherWidget: TOC<PartSignature<MyUIMessage, 'data-weather'>> = <template>
  <div class="weather-widget">
    {{#if (eq @part.data.status "loading")}}
      Getting weather for {{@part.data.city}}...
    {{else}}
      Weather in {{@part.data.city}}: {{@part.data.weather}}
    {{/if}}
  </div>
</template>;

const Text: TOC<PartSignature<MyUIMessage, 'text'>> = <template>
  <div>{{@part.text}}</div>
</template>;

const Source: TOC<PartSignature<MyUIMessage, 'source-url'>> = <template>
  <div class="source">Source: <a href={{@part.url}}>{{@part.title}}</a></div>
</template>;

export const parts: PartComponents<MyUIMessage> = {
  'data-weather': WeatherWidget,
  text: Text,
  'source-url': Source,
};
```

Parts render in message order. To group them (all data parts first, as the upstream React example does),
filter `message.parts` in a getter or helper and iterate the result with `#each`.

### Complete example

```gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { DefaultChatTransport } from 'ai';
import { MessageParts, useChat } from 'ember-ai-sdk';
import type { MyUIMessage } from '../ai/types';
import { parts } from './weather-parts'; // the PartComponents map above

export default class WeatherChat extends Component {
  @tracked input = '';

  chat = useChat<MyUIMessage>(this, {
    transport: new DefaultChatTransport({ api: '/api/chat' }),
    onData: (dataPart) => {
      // handle transient notifications
      if (dataPart.type === 'data-notification') {
        console.log('Notification:', dataPart.data.message);
      }
    },
  });

  updateInput = (event: Event) => (this.input = (event.target as HTMLInputElement).value);

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div>
        {{if (eq message.role "user") "User: " "AI: "}}
        <MessageParts @message={{message}} @components={{parts}} />
      </div>
    {{/each}}

    <form {{on "submit" this.submit}}>
      <input value={{this.input}} placeholder="Ask about the weather..." {{on "input" this.updateInput}} />
      <button type="submit">Send</button>
    </form>
  </template>
}
```

<EmberDemo name="data-ui-parts" height="320px" />

The data-ui-parts demo writes `data-weather` parts from inside a tool's `execute`, using the tool call id
as the part id:

<<< ../../examples/ember/server/routes/data-ui-parts.ts

## Use cases

- **RAG applications**: stream sources and retrieved documents.
- **Real-time status**: loading states and progress updates.
- **Collaborative tools**: live updates to shared artifacts.
- **Analytics**: usage data without cluttering the message history.
- **Notifications**: temporary alerts and status messages.

## Message metadata vs data parts

Both [message metadata](./message-metadata) and data parts send additional information with messages,
for different purposes.

### Message metadata

Metadata is for **message-level information** that describes the message as a whole:

- attached to the message as `message.metadata`;
- sent with the `messageMetadata` callback of `toUIMessageStream`;
- for timestamps, model info, token usage, user context;
- typed with your metadata type.

```ts
// server: send metadata about the message
return createUIMessageStreamResponse({
  stream: toUIMessageStream({
    stream: result.stream,
    messageMetadata: ({ part }) => {
      if (part.type === 'finish') {
        return {
          model: part.response.modelId,
          totalTokens: part.totalUsage.totalTokens,
          createdAt: Date.now(),
        };
      }
    },
  }),
});
```

### Data parts

Data parts are for **dynamic, arbitrary data**:

- added to `message.parts`;
- streamed with `createUIMessageStream` and `writer.write()`;
- reconciled (updated) by `id`;
- can be transient;
- for dynamic content, loading states, interactive components.

```ts
// server: stream data as part of the message content
writer.write({
  type: 'data-weather',
  id: 'weather-1',
  data: { city: 'San Francisco', status: 'loading' },
});
```
