# Chatbot Tool Usage

With `Chat` and [`streamText`](https://ai-sdk.dev/docs/reference/ai-sdk-core/stream-text), you can use
tools in your chatbot. The AI SDK supports three kinds of tools in this context:

1. automatically executed server-side tools;
2. automatically executed client-side tools;
3. tools that need user interaction, such as confirmation dialogs.

The flow is:

1. The user enters a message in the chat UI.
2. The message is sent to the API route.
3. In the server route, the language model generates tool calls during the `streamText` call.
4. All tool calls are forwarded to the client.
5. Server-side tools run with their `execute` method, and their results are forwarded to the client.
6. Client-side tools that run automatically are handled in the `onToolCall` callback. Call `addToolOutput`
   to provide the result.
7. Client-side tools that need user interaction are rendered in the UI. The tool calls and results are tool
   parts in the `parts` of the last assistant message.
8. When the user is done, `addToolOutput` adds the result to the chat.
9. With `sendAutomaticallyWhen`, the chat submits automatically when all tool results are available,
   which starts another round of this flow.

Tool calls and their execution are part of the assistant message as typed tool parts. A tool part starts as
a tool call and becomes a tool result when the tool has run; it holds the call and the result.

::: tip
Configure automatic submission of tool results with `sendAutomaticallyWhen`. The
`lastAssistantMessageIsCompleteWithToolCalls` helper submits when all tool results are available.
:::

## Example

This example uses three tools:

- `getWeatherInformation`: a server-side tool, executed automatically, that returns the weather in a city.
- `askForConfirmation`: a client-side tool that asks the user for confirmation.
- `getLocation`: a client-side tool, executed automatically, that returns a random city.

<EmberDemo name="use-chat-tools" height="360px" />

Click "What is the weather in Berlin?" (a server tool), or "Where am I?" (a confirmation, then a client tool).

### API route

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
import { z } from 'zod';

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
    tools: {
      // server-side tool with execute function:
      getWeatherInformation: {
        description: 'show the weather in a given city to the user',
        inputSchema: z.object({ city: z.string() }),
        execute: async ({}: { city: string }) => {
          const weatherOptions = ['sunny', 'cloudy', 'rainy', 'snowy', 'windy'];
          return weatherOptions[Math.floor(Math.random() * weatherOptions.length)];
        },
      },
      // client-side tool that starts user interaction:
      askForConfirmation: {
        description: 'Ask the user for confirmation.',
        inputSchema: z.object({
          message: z.string().describe('The message to ask for confirmation.'),
        }),
      },
      // client-side tool that is automatically executed on the client:
      getLocation: {
        description: 'Get the user location. Always ask for confirmation before using this tool.',
        inputSchema: z.object({}),
      },
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

### Client-side component

The component renders tool calls as typed tool parts. Three things are worth noting:

1. The `onToolCall` callback handles client-side tools that run automatically. Here `getLocation`
   returns a random city. Call `addToolOutput` to provide the result, without `await`, to avoid deadlocks.

   ::: tip
   Check `if (toolCall.dynamic)` first in `onToolCall`. Without it, TypeScript can't narrow
   `toolCall.toolName` to your tool names when you pass it to `addToolOutput`.
   :::

2. `sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls` submits automatically when all
   tool results are available.
3. The `parts` of assistant messages contain tool parts with typed names such as `tool-askForConfirmation`.
   `askForConfirmation` is rendered in the UI: it asks the user and shows the answer once the user
   confirms or denies. The result is added with `addToolOutput`, whose `tool` parameter types the output.

Typed tool parts also have the `approval-requested`, `approval-responded` and `output-denied` states.
Handle them when you render `part.state` exhaustively, even when a tool needs no approval; see
[Tool execution approval](#tool-execution-approval).

This version renders each tool with its own component through [`<MessageParts>`](./generative-user-interfaces),
so every component gets its tool part with typed `input` and `output`:

```gts
// app/components/chat.gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import type { TOC } from '@ember/component/template-only';
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from 'ai';
import { MessageParts, useChat, type PartComponents, type PartSignature } from 'ember-ai-sdk';

type ChatMessage = UIMessage<
  unknown,
  never,
  {
    getWeatherInformation: { input: { city: string }; output: string };
    askForConfirmation: { input: { message: string }; output: string };
    getLocation: { input: Record<string, never>; output: string };
  }
>;

const json = (value: unknown) => JSON.stringify(value, null, 2);

class Confirmation extends Component<PartSignature<ChatMessage, 'tool-askForConfirmation'>> {
  answer = (output: string) => {
    // @chat is the chat passed to <MessageParts @chat>
    void this.args.chat?.addToolOutput({
      tool: 'askForConfirmation',
      toolCallId: this.args.part.toolCallId,
      output,
    });
  };

  <template>
    {{#if (eq @part.state "input-streaming")}}
      <div>Loading confirmation request...</div>
    {{else if (eq @part.state "input-available")}}
      <div>
        {{@part.input.message}}
        <button type="button" {{on "click" (fn this.answer "Yes, confirmed.")}}>Yes</button>
        <button type="button" {{on "click" (fn this.answer "No, denied")}}>No</button>
      </div>
    {{else if (eq @part.state "output-available")}}
      <div>Confirmation result: {{@part.output}}</div>
    {{else if (eq @part.state "output-error")}}
      <div>Error: {{@part.errorText}}</div>
    {{/if}}
  </template>
}

const Location: TOC<PartSignature<ChatMessage, 'tool-getLocation'>> = <template>
  {{#if (eq @part.state "input-streaming")}}
    <div>Preparing location request...</div>
  {{else if (eq @part.state "input-available")}}
    <div>Getting location...</div>
  {{else if (eq @part.state "output-available")}}
    <div>Location: {{@part.output}}</div>
  {{else if (eq @part.state "output-error")}}
    <div>Error getting location: {{@part.errorText}}</div>
  {{/if}}
</template>;

const Weather: TOC<PartSignature<ChatMessage, 'tool-getWeatherInformation'>> = <template>
  {{#if (eq @part.state "input-streaming")}}
    {{! example of pre-rendering streaming tool inputs: }}
    <pre>{{json @part}}</pre>
  {{else if (eq @part.state "input-available")}}
    <div>Getting weather information for {{@part.input.city}}...</div>
  {{else if (eq @part.state "output-available")}}
    <div>Weather in {{@part.input.city}}: {{@part.output}}</div>
  {{else if (eq @part.state "output-error")}}
    <div>Error getting weather for {{@part.input.city}}: {{@part.errorText}}</div>
  {{/if}}
</template>;

const parts: PartComponents<ChatMessage> = {
  'tool-askForConfirmation': Confirmation,
  'tool-getLocation': Location,
  'tool-getWeatherInformation': Weather,
};

export default class ChatComponent extends Component {
  @tracked input = '';

  chat = useChat<ChatMessage>(this, {
    transport: new DefaultChatTransport({ api: '/api/chat' }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    // run client-side tools that are automatically executed:
    onToolCall: async ({ toolCall }) => {
      // check if it's a dynamic tool first for proper type narrowing
      if (toolCall.dynamic) return;

      if (toolCall.toolName === 'getLocation') {
        const cities = ['New York', 'Los Angeles', 'Chicago', 'San Francisco'];
        // no await: avoids potential deadlocks
        void this.chat.addToolOutput({
          tool: 'getLocation',
          toolCallId: toolCall.toolCallId,
          output: cities[Math.floor(Math.random() * cities.length)]!,
        });
      }
    },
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
    {{#each this.chat.messages key="id" as |message|}}
      <div>
        <strong>{{message.role}}: </strong>
        {{! text parts render as plain text when they have no component }}
        <MessageParts @message={{message}} @components={{parts}} @chat={{this.chat}} />
      </div>
    {{/each}}

    <form {{on "submit" this.submit}}>
      <input value={{this.input}} {{on "input" this.updateInput}} />
    </form>
  </template>
}
```

You can also branch on `part.type` and `part.state` inline in one template, as the
[use-chat-tools example](/examples/use-chat-tools) does (a port of the Nuxt example). Glint does not narrow `part`
through an `eq` helper, so in a type-checked template separate components with
[`PartSignature`](./generative-user-interfaces#typing-part-components) are the type-safe way.

### Error handling

A client-side tool can fail. Call `addToolOutput` with `state: 'output-error'` and an `errorText` instead
of `output`:

```ts
chat = useChat<ChatMessage>(this, {
  transport: new DefaultChatTransport({ api: '/api/chat' }),
  sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
  onToolCall: async ({ toolCall }) => {
    if (toolCall.dynamic) return;

    if (toolCall.toolName === 'getLocation') {
      try {
        const location = await getLocation();
        // no await: avoids potential deadlocks
        void this.chat.addToolOutput({
          tool: 'getLocation',
          toolCallId: toolCall.toolCallId,
          output: location,
        });
      } catch {
        void this.chat.addToolOutput({
          tool: 'getLocation',
          toolCallId: toolCall.toolCallId,
          state: 'output-error',
          errorText: 'Unable to get the user location',
        });
      }
    }
  },
});
```

`isToolOutputErrorUIPart` identifies failed static and dynamic tool parts without checking the state.
As a part component for every tool (the `tool` fallback key):

```gts
import { isToolOutputErrorUIPart } from 'ai';
import type { TOC } from '@ember/component/template-only';
import type { PartSignature } from 'ember-ai-sdk';

const ToolError: TOC<PartSignature<ChatMessage, 'tool'>> = <template>
  {{#if (isToolOutputErrorUIPart @part)}}
    <div role="alert">{{@part.errorText}}</div>
  {{/if}}
</template>;
```

## Tool execution approval

Tool execution approval asks the user before a server-side tool runs. Unlike [client-side tools](#example)
that run in the browser, tools with approval still run on the server, but only after the user approves.

Use it to:

- confirm sensitive operations (payments, deletions, external API calls);
- let users review tool inputs before execution;
- add human oversight to automated workflows.

For tools that must run in the browser (UI state, browser APIs), use client-side tools instead.

### Server setup

Enable approval with `toolApproval` on `streamText` (the older `needsApproval` property on tools is
deprecated):

```ts
import { createUIMessageStreamResponse, streamText, tool, toUIMessageStream } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';

export async function POST(request: Request) {
  const { messages } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    messages,
    tools: {
      getWeather: tool({
        description: 'Get the weather in a location',
        inputSchema: z.object({ city: z.string() }),
        execute: async ({ city }) => fetchWeather(city),
      }),
    },
    toolApproval: { getWeather: 'user-approval' },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

### Client-side approval UI

When a tool needs manual approval, its part's state is `approval-requested`. Automatic approvals and
denials go through the same states, but set `part.approval.isAutomatic`, so you can render the status
without calling `addToolApprovalResponse`. Automatic decisions can include `part.approval.reason`.

As a part component for the `getWeather` tool:

```gts
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import type { PartSignature } from 'ember-ai-sdk';

export default class GetWeatherPart extends Component<PartSignature<MyUIMessage, 'tool-getWeather'>> {
  respond = (approved: boolean) => {
    const part = this.args.part;
    if (part.state !== 'approval-requested') return;
    void this.args.chat?.addToolApprovalResponse({ id: part.approval.id, approved });
  };

  <template>
    {{#if (eq @part.state "approval-requested")}}
      {{#if @part.approval.isAutomatic}}
        <div>Checking approval for {{@part.input.city}}...</div>
      {{else}}
        <div>
          <p>Get weather for {{@part.input.city}}?</p>
          {{#if @part.approval.requestReason}}<p>{{@part.approval.requestReason}}</p>{{/if}}
          <button type="button" {{on "click" (fn this.respond true)}}>Approve</button>
          <button type="button" {{on "click" (fn this.respond false)}}>Deny</button>
        </div>
      {{/if}}
    {{else if (eq @part.state "approval-responded")}}
      <div>
        Weather request for {{@part.input.city}} was
        {{if @part.approval.isAutomatic "automatically"}}
        {{if @part.approval.approved "approved" "denied"}}.
        {{#if @part.approval.reason}}Reason: {{@part.approval.reason}}{{/if}}
      </div>
    {{else if (eq @part.state "output-available")}}
      <div>Weather in {{@part.input.city}}: {{@part.output}}</div>
    {{else if (eq @part.state "output-denied")}}
      <div>
        Weather request for {{@part.input.city}} was denied.
        {{#if @part.approval.reason}}Reason: {{@part.approval.reason}}{{/if}}
      </div>
    {{/if}}
  </template>
}
```

Register it under the `tool-getWeather` key of your `PartComponents` and pass the chat to
`<MessageParts>` as `@chat` (see [Generative User Interfaces](./generative-user-interfaces)); `@chat`
gives the component `addToolApprovalResponse`.

Call `addToolApprovalResponse` only for manual approvals. Automatic decisions already arrive as
`approval-requested` and `approval-responded`, and denied executions continue to `output-denied`.

For manual approval requests, the reason why approval is required is in `part.approval.requestReason`,
separate from the optional response `reason` you pass to `addToolApprovalResponse`. A reason given with a
denial is included in the `execution-denied` tool result the model sees. A reason given with an approval is
recorded on the part, but not sent to the model. To collect input from the user for a tool, use a
client-side tool and `addToolOutput`.

Approval requests can carry an `approvalDescriptor` with application-specific metadata; it is available as
`part.approval.descriptor` from `approval-requested` on.

<EmberDemo name="tool-approval" height="360px" />

### Securing approvals for sensitive tools

The client sends the whole message history to the server each turn, so a modified client could fabricate
an approval. For sensitive tools, add `experimental_toolApprovalSecret` so the server verifies that it
issued the approval:

```ts
const result = streamText({
  model: openai('gpt-4o'),
  messages,
  tools: { deleteFile },
  toolApproval: { deleteFile: 'user-approval' },
  experimental_toolApprovalSecret: process.env.TOOL_APPROVAL_SECRET,
});
```

See the AI SDK's [Security Considerations](https://ai-sdk.dev/docs/agents/tool-approvals#security-considerations).

### Auto-submit after approval

::: tip
If nothing happens after you approve a tool execution, call `sendMessage()` yourself or configure
`sendAutomaticallyWhen`.
:::

Use `lastAssistantMessageIsCompleteWithApprovalResponses` to continue automatically after approvals:

```ts
import { lastAssistantMessageIsCompleteWithApprovalResponses } from 'ai';

chat = useChat(this, {
  sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
});
```

### Human in the loop with client-side tools

The [human-in-the-loop example](/examples/human-in-the-loop) implements approval with client-side tools:
tools without `execute` are confirmed in the UI with `addToolOutput`, and the server runs them when the
next request arrives. Its part component handles every static tool with the `tool` fallback key:

<EmberDemo name="human-in-the-loop" height="320px" />

## Dynamic tools

Dynamic tools (tools whose types are not known at compile time) produce generic `dynamic-tool` parts
instead of `tool-<name>` parts. Register a component for the `dynamic-tool` key:

```gts
const json = (value: unknown) => JSON.stringify(value, null, 2);

const DynamicTool: TOC<PartSignature<MyUIMessage, 'dynamic-tool'>> = <template>
  <div>
    <h4>Tool: {{@part.toolName}}</h4>
    {{#if (eq @part.state "input-streaming")}}
      <pre>{{json @part.input}}</pre>
    {{else if (eq @part.state "output-available")}}
      <pre>{{json @part.output}}</pre>
    {{else if (eq @part.state "output-error")}}
      <div>Error: {{@part.errorText}}</div>
    {{/if}}
  </div>
</template>;

const parts: PartComponents<MyUIMessage> = {
  // static tools with specific (`tool-${toolName}`) types
  'tool-getWeatherInformation': WeatherDisplay,
  // dynamic tools use the generic `dynamic-tool` type
  'dynamic-tool': DynamicTool,
};
```

Dynamic tools are useful with:

- MCP (Model Context Protocol) tools without schemas;
- user-defined functions loaded at runtime;
- external tool providers.

<EmberDemo name="dynamic-tools" height="320px" />

## Tool call streaming

Tool call streaming is on by default: tool inputs stream in while they are generated, so you can show them
in real time.

```ts
export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
    // tool call streaming is enabled by default
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

Partial tool calls are part of the tool parts. Use `state` to render the right UI. One component for all
three tools, registered under the `tool` key:

```gts
const json = (value: unknown) => JSON.stringify(value, null, 2);

const AnyTool: TOC<PartSignature<ChatMessage, 'tool'>> = <template>
  {{#if (eq @part.state "input-streaming")}}
    <pre>{{json @part.input}}</pre>
  {{else if (eq @part.state "input-available")}}
    <pre>{{json @part.input}}</pre>
  {{else if (eq @part.state "approval-requested")}}
    <div>Approval requested.</div>
  {{else if (eq @part.state "approval-responded")}}
    <div>Approval response received.</div>
  {{else if (eq @part.state "output-available")}}
    <pre>{{json @part.output}}</pre>
  {{else if (eq @part.state "output-error")}}
    <div>Error: {{@part.errorText}}</div>
  {{else if (eq @part.state "output-denied")}}
    <div>Tool call denied.</div>
  {{/if}}
</template>;
```

As `input` streams, only the `pre` that shows it re-renders: the part is a tracked object whose `input` key
is updated in place (see [Rendering performance](./performance)).

## Step start parts

With multi-step tool calls, the AI SDK adds `step-start` parts to assistant messages. To show the
boundaries between steps, render them as separators (the first one is skipped by checking `@index`):

```gts
const StepStart: TOC<PartSignature<ChatMessage, 'step-start'>> = <template>
  {{#if @index}}
    <div class="text-gray-500"><hr class="my-2 border-gray-300" /></div>
  {{/if}}
</template>;
```

## Server-side multi-step calls

You can also run multi-step calls on the server with `streamText`. This works when every invoked tool has
an `execute` function on the server:

```ts
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { z } from 'zod';

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
    tools: {
      getWeatherInformation: {
        description: 'show the weather in a given city to the user',
        inputSchema: z.object({ city: z.string() }),
        // tool has execute function:
        execute: async ({}: { city: string }) => {
          const weatherOptions = ['sunny', 'cloudy', 'rainy', 'snowy', 'windy'];
          return weatherOptions[Math.floor(Math.random() * weatherOptions.length)];
        },
      },
    },
    stopWhen: isStepCount(5),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

## Errors

Models make errors when calling tools, and tools can fail while they run. By default, the client receives
the same error text for a failed tool call as the model: tool execution errors and invalid tool calls. The
UI messages are sent back to the model on the next request, so they keep the text the model's answers are
based on.

::: warning
The error text of a failed tool call can contain details from your server, such as host names or file
paths, and the model can repeat it. Catch the error in the tool's `execute` function and throw an error
with a safe message.
:::

```ts
const weatherTool = tool({
  description: 'Get the weather in a location',
  inputSchema: z.object({ location: z.string() }),
  execute: async ({ location }) => {
    try {
      return await getWeather(location);
    } catch (error) {
      console.error(error); // the details stay on the server
      // the model and the client receive this message:
      throw new Error('The weather service is unavailable.');
    }
  },
});
```

`execute` does not run for an invalid tool call; its error text contains the input the model generated,
the validation messages, or the names of the available tools. Only `redactToolErrors` replaces it.
Errors of tools marked `providerExecuted: true` are sent unchanged.

### Redacting tool errors

To replace the error text of failed tool calls before it reaches the client, set `redactToolErrors: true`.
The text then comes from `onError`, which returns "An error occurred." by default:

```ts
return createUIMessageStreamResponse({
  stream: toUIMessageStream({ stream: result.stream, redactToolErrors: true }),
});
```

A custom `onError` handles failed tool calls too, unless you set `redactToolErrors: false`.

### Tool error text and message history

During a server-side multi-step call, the model receives the full error text of a failed tool call. With
redaction, the UI receives a different text, so the tool result that `convertToModelMessages` recreates on
the next request is not the one the model saw. Some models bind their reasoning to the preceding messages
and reject such a request (e.g. Anthropic models with preserved thinking). If you redact tool errors, set
`sendReasoning: false`, or, with Anthropic adaptive thinking, set
`thinking.blockBinding.prefixMismatchBehavior` to `drop_block`.

### Stream errors

Errors not tied to a tool call, such as a failed request to the provider, never reach the model. They are
masked and show up as "An error occurred." in the UI. Customize them with `onError` on
`toUIMessageStream`:

```ts
export function errorHandler(error: unknown) {
  if (error == null) return 'unknown error';
  if (typeof error === 'string') return error;
  // matches the error text that the model receives for a failed tool call
  if (error instanceof Error) return error.toString();
  return JSON.stringify(error);
}

return createUIMessageStreamResponse({
  stream: toUIMessageStream({ stream: result.stream, onError: errorHandler }),
});
```
