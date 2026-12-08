# Generative User Interfaces

Generative user interfaces (generative UI) let a large language model go beyond text and "generate UI":
the answer contains a weather card, a stock chart, a confirmation dialog. This makes for a more engaging,
AI-native experience.

<EmberDemo name="generative-ui" height="600px" />

Click a prompt: the answer streams reasoning, a weather tool call, an itinerary data part that fills in as
the server rewrites it, sources, and a hotel booking that waits for your approval. Each part is rendered by
its own component; the [Generative UI showcase](/examples/generative-ui) has the source of all of them.

At the core of generative UI are [tools](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling):
functions you give the model for specialized tasks, like getting the weather in a location. The model
decides when and how to call them. Generative UI connects the result of a tool call to a component:

1. You give the model a prompt or a conversation, and a set of tools.
2. Depending on the context, the model calls a tool.
3. The tool runs and returns data.
4. The data is passed to a component that renders it.

The same works for [data parts](./streaming-data) your server writes into the stream, for reasoning,
sources and files: every part of a message can be rendered by a component.

In React, you write that as a `switch` over `part.type` inside `message.parts.map(...)`. ember-ai-sdk
gives you a component for it, `<MessageParts>`, and a type, `PartComponents`, that maps each part type of
your message to a component whose `@part` argument is narrowed to that part: a `tool-getWeather`
component gets the typed `input` and `output` of `getWeather`, a `data-weather` component gets the typed
`data`.

<EmberDemo name="data-ui-parts" height="320px" />

Click a suggestion, or ask about the weather in a city. The server's weather tool writes a `data-weather` part with
`status: 'loading'` and updates it to `success`; the component registered for `data-weather` renders both
states.

## Build a generative UI chat interface

Let's build a chat that handles text and renders components for tool calls.

### Basic chat implementation

Start with a basic chat. `<MessageParts>` without components renders text parts as plain text and skips
everything else:

```gts
// app/components/chat.gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { MessageParts, useChat } from 'ember-ai-sdk';

export default class Chat extends Component {
  @tracked input = '';

  chat = useChat(this);

  updateInput = (event: Event) => (this.input = (event.target as HTMLInputElement).value);

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div>
        <div>{{if (eq message.role "user") "User: " "AI: "}}</div>
        <div><MessageParts @message={{message}} /></div>
      </div>
    {{/each}}

    <form {{on "submit" this.submit}}>
      <input value={{this.input}} placeholder="Type a message..." {{on "input" this.updateInput}} />
      <button type="submit">Send</button>
    </form>
  </template>
}
```

The API route handles the chat requests:

```ts
// POST /api/chat
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { openai } from '@ai-sdk/openai';

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    instructions: 'You are a friendly assistant!',
    messages: await convertToModelMessages(messages),
    stopWhen: isStepCount(5),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

### Create a tool

Before adding components, create a tool. It lets the model perform an action, here fetching weather
information. The file is shared by the server (which runs the tool) and the client (which takes its
types from it):

```ts
// ai/tools.ts
import { tool as createTool, type InferUITools, type UIDataTypes, type UIMessage } from 'ai';
import { z } from 'zod';

export const weatherTool = createTool({
  description: 'Display the weather for a location',
  inputSchema: z.object({
    location: z.string().describe('The location to get the weather for'),
  }),
  execute: async function ({ location }) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return { weather: 'Sunny', temperature: 75, location };
  },
});

export const tools = {
  displayWeather: weatherTool,
};

// the message type of this chat: its tool parts are typed from the tools
export type ChatMessage = UIMessage<never, UIDataTypes, InferUITools<typeof tools>>;
```

The tool simulates fetching the weather and returns after 2 seconds. In a real application you would call
a weather service.

Importing `ai/tools.ts` in the browser pulls in the tool definitions (and zod). To keep them out of the
client bundle, import only the type: `import type { ChatMessage } from '../ai/tools'`.

### Update the API route

Add the tools to the `streamText` call:

```ts
// POST /api/chat
import { tools } from '../ai/tools';

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    instructions: 'You are a friendly assistant!',
    messages: await convertToModelMessages(messages),
    stopWhen: isStepCount(5),
    tools,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

### Create UI components

A component that shows the weather. It knows nothing about the AI SDK:

```gts
// app/components/weather.gts
import type { TOC } from '@ember/component/template-only';

export interface WeatherSignature {
  Args: { temperature: number; weather: string; location: string };
}

const Weather: TOC<WeatherSignature> = <template>
  <div>
    <h2>Current Weather for {{@location}}</h2>
    <p>Condition: {{@weather}}</p>
    <p>Temperature: {{@temperature}}°C</p>
  </div>
</template>;

export default Weather;
```

And a part component that renders the `displayWeather` tool part in each of its states. Its signature,
`PartSignature<ChatMessage, 'tool-displayWeather'>`, narrows `@part` to that tool's part, so
`@part.output` is `{ weather: string; temperature: number; location: string }`:

```gts
// app/components/display-weather-part.gts
import type { TOC } from '@ember/component/template-only';
import type { PartSignature } from 'ember-ai-sdk';
import type { ChatMessage } from '../../ai/tools';
import Weather from './weather.gts';

const DisplayWeatherPart: TOC<PartSignature<ChatMessage, 'tool-displayWeather'>> = <template>
  {{#if (eq @part.state "input-available")}}
    <div>Loading weather...</div>
  {{else if (eq @part.state "output-available")}}
    <Weather
      @location={{@part.output.location}}
      @weather={{@part.output.weather}}
      @temperature={{@part.output.temperature}}
    />
  {{else if (eq @part.state "output-error")}}
    <div>Error: {{@part.errorText}}</div>
  {{/if}}
</template>;

export default DisplayWeatherPart;
```

### Render the weather component

Tool parts have typed names: `tool-${toolName}`. Map the `tool-displayWeather` type to the part component
and pass the map to `<MessageParts>`:

```gts
// app/components/chat.gts
import { MessageParts, useChat, type PartComponents } from 'ember-ai-sdk';
import type { ChatMessage } from '../../ai/tools';
import DisplayWeatherPart from './display-weather-part.gts';

const parts: PartComponents<ChatMessage> = {
  'tool-displayWeather': DisplayWeatherPart,
};

export default class Chat extends Component {
  chat = useChat<ChatMessage>(this);
  // ...

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div>
        <div>{{if (eq message.role "user") "User: " "AI: "}}</div>
        <div><MessageParts @message={{message}} @components={{parts}} /></div>
      </div>
    {{/each}}
    {{! the form }}
  </template>
}
```

In this component you:

1. keep the input in a tracked property and send it with `sendMessage`;
2. render each message's `parts` with `<MessageParts>`;
3. map the `tool-displayWeather` part type to a component that handles its states (`input-available`,
   `output-available`, `output-error`). Text parts, which have no component, render as plain text.

The model now answers "What's the weather in Berlin?" with a weather card.

## Expanding your generative UI application

Add more tools and components for a richer experience.

### Adding more tools

Define the tool next to the first one:

```ts
// ai/tools.ts
export const stockTool = createTool({
  description: 'Get price for a stock',
  inputSchema: z.object({
    symbol: z.string().describe('The stock symbol to get the price for'),
  }),
  execute: async function ({ symbol }) {
    // simulated API call
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return { symbol, price: 100 };
  },
});

export const tools = {
  displayWeather: weatherTool,
  getStockPrice: stockTool,
};
```

Create its part component:

```gts
// app/components/stock-part.gts
import type { TOC } from '@ember/component/template-only';
import type { PartSignature } from 'ember-ai-sdk';
import type { ChatMessage } from '../../ai/tools';

const StockPart: TOC<PartSignature<ChatMessage, 'tool-getStockPrice'>> = <template>
  {{#if (eq @part.state "input-available")}}
    <div>Loading stock price...</div>
  {{else if (eq @part.state "output-available")}}
    <div>
      <h2>Stock Information</h2>
      <p>Symbol: {{@part.output.symbol}}</p>
      <p>Price: ${{@part.output.price}}</p>
    </div>
  {{else if (eq @part.state "output-error")}}
    <div>Error: {{@part.errorText}}</div>
  {{/if}}
</template>;

export default StockPart;
```

And add it to the map. Nothing else changes:

```ts
const parts: PartComponents<ChatMessage> = {
  'tool-displayWeather': DisplayWeatherPart,
  'tool-getStockPrice': StockPart,
};
```

Since `ChatMessage` is inferred from `tools`, the map only accepts the keys of your message's part types.
A typo (`'tool-getStockPrise'`) or a component for the wrong part (`'tool-getStockPrice': DisplayWeatherPart`)
is a type error in `ember-tsc`.

## `<MessageParts>` in depth

```gts
<MessageParts @message={{message}} @components={{parts}} @chat={{this.chat}} as |part index|>
  {{! rendered for parts that have no component }}
</MessageParts>
```

| Argument | Type | Description |
| --- | --- | --- |
| `@message` | `UI_MESSAGE` | The message whose `parts` are rendered. |
| `@components` | `PartComponents<UI_MESSAGE>` | Components by part type. Optional. |
| `@chat` | `AbstractChat<UI_MESSAGE>` | Passed to every part component as `@chat`. Optional. |

See the [API reference](/api/message-parts) for every type.

### How a part finds its component

For each part, `<MessageParts>` looks up, in order:

1. the component registered for the exact `type`: `text`, `reasoning`, `file`, `source-url`,
   `source-document`, `step-start`, `dynamic-tool`, `tool-<name>`, `data-<name>`, ...;
2. the category fallback: `tool` for any `tool-*` part, `data` for any `data-*` part;
3. the `default` component;
4. the block, which yields the part and its index;
5. nothing, except for `text` parts, which render as their plain text.

So `<MessageParts>` with only a `@message` and no components is a plain-text renderer, and you can add
components one part type at a time.

### What part components receive

Every part component gets the same arguments (`PartArgs`):

| Argument | Description |
| --- | --- |
| `@part` | The part, narrowed to the key it was registered under. Reactive: its fields update as it streams. |
| `@message` | The message the part belongs to (e.g. for `@message.role` or `@message.metadata`). |
| `@index` | The index of the part in `message.parts` (e.g. to skip the first `step-start`). |
| `@chat` | The chat passed to `<MessageParts @chat>`, for `addToolOutput`, `addToolApprovalResponse` and `sendMessage`. `undefined` when none was passed. |

### Typing part components

`PartSignature<UI_MESSAGE, KEY>` is the signature of a component registered under `KEY`. Use it with
template-only components (`TOC`) or class components:

```gts
import Component from '@glimmer/component';
import type { TOC } from '@ember/component/template-only';
import type { UIMessage } from 'ai';
import type { PartSignature } from 'ember-ai-sdk';

type MyMessage = UIMessage<
  { createdAt: number }, // metadata
  { weather: { city: string; temperature: number } }, // data parts
  { getWeather: { input: { city: string }; output: { temperature: number } } } // tools
>;

// text: @part is a TextUIPart
const Text: TOC<PartSignature<MyMessage, 'text'>> = <template>
  <p>{{@part.text}}</p>
</template>;

// a tool: @part.input is { city: string }, @part.output is { temperature: number }
const WeatherTool: TOC<PartSignature<MyMessage, 'tool-getWeather'>> = <template>
  <div data-state={{@part.state}}>
    {{@part.input.city}}
    {{#if @part.output}}{{@part.output.temperature}}°{{/if}}
  </div>
</template>;

// a data part: @part.data is { city: string; temperature: number }
const WeatherData: TOC<PartSignature<MyMessage, 'data-weather'>> = <template>
  <div>{{@part.data.city}}: {{@part.data.temperature}}°</div>
</template>;

// the fallbacks: any static tool part, any data part, any part
const AnyTool: TOC<PartSignature<MyMessage, 'tool'>> = <template>{{@part.type}}</template>;
const AnyData: TOC<PartSignature<MyMessage, 'data'>> = <template>{{@part.type}}</template>;
const Fallback: TOC<PartSignature<MyMessage>> = <template>{{@part.type}} #{{@index}}</template>;

// a class component, when the part needs behavior
class Reasoning extends Component<PartSignature<MyMessage, 'reasoning'>> {
  get streaming() {
    return this.args.part.state === 'streaming';
  }

  <template>
    <details open={{this.streaming}}>
      <summary>Reasoning</summary>
      <pre>{{@part.text}}</pre>
    </details>
  </template>
}
```

`PartComponents<MyMessage>` is a mapped type over `MyMessage['parts'][number]['type']` plus the `tool`,
`data` and `default` keys, so it only accepts keys your message can contain, and each value must accept
the part of its key:

```ts
const parts: PartComponents<MyMessage> = {
  text: Text,
  reasoning: Reasoning,
  'tool-getWeather': WeatherTool,
  'data-weather': WeatherData,
  tool: AnyTool, // other tools
  data: AnyData, // other data parts
  default: Fallback, // everything else
};
```

The lower-level types are exported too: `PartOf<UI_MESSAGE>` (the union of a message's parts),
`PartForKey<UI_MESSAGE, KEY>` (the part a key renders), `PartArgs<UI_MESSAGE, PART>` (the arguments) and
`PartComponent<UI_MESSAGE, PART>` (a component that accepts them). Use them to write your own renderers
or helpers.

### Interactive parts: `@chat`

Pass the chat to `<MessageParts>` and part components can act on it: answer a client-side tool with
`addToolOutput`, respond to an approval with `addToolApprovalResponse`, or send a follow-up with
`sendMessage`. This is a confirmation tool rendered as a component:

```gts
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import type { PartSignature } from 'ember-ai-sdk';

export default class AskForConfirmation extends Component<
  PartSignature<ChatMessage, 'tool-askForConfirmation'>
> {
  answer = (output: string) => {
    void this.args.chat?.addToolOutput({
      tool: 'askForConfirmation', // typed: only tools of ChatMessage
      toolCallId: this.args.part.toolCallId,
      output, // typed: the tool's output type
    });
  };

  <template>
    {{#if (eq @part.state "input-available")}}
      {{@part.input.message}}
      <button type="button" {{on "click" (fn this.answer "Yes, confirmed.")}}>Yes</button>
      <button type="button" {{on "click" (fn this.answer "No, denied")}}>No</button>
    {{else if (eq @part.state "output-available")}}
      {{@part.output}}
    {{/if}}
  </template>
}
```

```gts
<MessageParts @message={{message}} @components={{parts}} @chat={{this.chat}} />
```

`@chat` is typed `AbstractChat<UI_MESSAGE>`, so `addToolOutput` checks the tool name and the output type
against your message type. It is optional, because `<MessageParts>` can render without a chat (e.g. a
read-only transcript); hence the `?.`.

The tool approval demo renders the `tool-weather` part with a class component that calls
`addToolApprovalResponse`:

<EmberDemo name="tool-approval" height="340px" />

<<< ../../examples/ember/app/components/tool/weather-with-approval-view.gts

### Data parts

[Data parts](./streaming-data) that the server writes with `writer.write({ type: 'data-weather', ... })`
are rendered like tool parts, under their `data-<name>` key. A part written again with the same `id` is
updated in place, so its component re-renders the changed fields: a loading state turns into the result
without remounting.

<<< ../../examples/ember/app/examples/data-ui-parts.gts

### Dynamic tools

Tools whose types are unknown at compile time (MCP tools, tools loaded at runtime) produce
`dynamic-tool` parts. Register a component under `dynamic-tool`, and use `@part.toolName` to tell them
apart:

<EmberDemo name="dynamic-tools" height="320px" />

<<< ../../examples/ember/app/examples/dynamic-tools.gts

### Rendering without components: the block

Parts with no component are yielded to the block, with their index. Use it for one-off parts, or to
migrate an inline template one part type at a time:

```gts
<MessageParts @message={{message}} @components={{parts}} as |part index|>
  {{#if (eq part.type "source-url")}}
    <a href={{part.url}}>{{part.title}}</a>
  {{/if}}
</MessageParts>
```

The block's `part` is the whole part union (`PartOf<UI_MESSAGE>`), not narrowed.

### Performance

`<MessageParts>` iterates `@message.parts` by identity, and the parts are tracked objects that the stream
patches key by key:

- a streamed token updates the `text` of one part: only the `@part.text` expression in that part's component
  re-renders;
- a new part (a tool call, a data part) mounts one new component; the existing ones are untouched;
- a tool part going from `input-available` to `output-available` updates `state` and `output` of the same
  part object: the component stays mounted and re-renders those fields.

So part components can hold state (an open/closed toggle, a chart instance) for the life of the part. See
[Rendering performance](./performance) for the measurements.

## More examples

- [Tool approval](/examples/tool-approval): server-side tools that need approval, rendered with a class
  part component.
- [Human in the loop](/examples/human-in-the-loop): client-side confirmation with the `tool` fallback key.
- [Data UI parts](/examples/data-ui-parts): a data part that updates from loading to success.
- [Dynamic tools](/examples/dynamic-tools): static and dynamic tools, and `step-start` separators.
- [Reasoning](/examples/reasoning) and [Sources](/examples/sources): reasoning and source parts.
