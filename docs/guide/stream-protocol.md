# Stream Protocols

`Chat` and `Completion` read text streams and data streams. The stream protocol defines how data is
streamed to the frontend on top of HTTP. This page describes both protocols and how to use them on the
backend and the frontend.

Use it to build compatible endpoints in another language, e.g. Python (see the AI SDK's
[FastAPI example](https://github.com/vercel/ai/tree/main/examples/next-fastapi)), or a custom frontend.

## Text stream protocol

A text stream contains chunks of plain text that are streamed to the frontend and appended together to
form the full response.

Text streams are supported by `Chat`, `Completion` and `StructuredObject`. Use `TextStreamChatTransport`
with `Chat`, or set `streamProtocol: 'text'` on `Completion`. `StructuredObject` always reads text.

On the backend, generate text streams with `streamText`: pass the result's `stream` to `toTextStream` and
return it with `createTextStreamResponse`.

::: info
Text streams only carry text. To stream tool calls and other data, use data streams.
:::

### Text stream example

```gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { TextStreamChatTransport, type UIMessage } from 'ai';
import { useChat } from 'ember-ai-sdk';

const textOf = (message: UIMessage) =>
  message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('');

export default class TextChat extends Component {
  @tracked input = '';

  chat = useChat(this, {
    transport: new TextStreamChatTransport({ api: '/api/chat' }),
  });

  updateInput = (event: Event) => (this.input = (event.target as HTMLInputElement).value);

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div class="whitespace-pre-wrap">
        {{if (eq message.role "user") "User: " "AI: "}}{{textOf message}}
      </div>
    {{/each}}

    <form {{on "submit" this.submit}}>
      <input value={{this.input}} placeholder="Say something..." {{on "input" this.updateInput}} />
    </form>
  </template>
}
```

```ts
// POST /api/chat
import {
  convertToModelMessages,
  createTextStreamResponse,
  streamText,
  toTextStream,
  type UIMessage,
} from 'ai';
import { openai } from '@ai-sdk/openai';

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
  });

  return createTextStreamResponse({
    stream: toTextStream({ stream: result.stream }),
  });
}
```

The [structured-object](/examples/structured-object) and [useObject](/examples/use-object) examples
use text streams.

## Data Stream Protocol

A data stream follows a special protocol that the AI SDK provides to send information to the frontend.

The data stream protocol uses Server-Sent Events (SSE) format for improved standardization, keep-alive through ping, reconnect capabilities, and better cache handling.

::: info
When you provide data streams from a custom backend, you need to set the
`x-vercel-ai-ui-message-stream` header to `v1`.
:::

The following stream parts are currently supported:

### Message Start Part

Indicates the beginning of a new message. It can optionally include a `messageId` and `messageMetadata`.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"start","messageId":"msg_123","messageMetadata":{"createdAt":1760500000000}}
```

When provided, `messageId` is used as the ID of the assistant message on the client,
and `messageMetadata` is added to `message.metadata` (see [Message Metadata Part](#message-metadata-part)).

### Text Parts

Text content is streamed using a start/delta/end pattern with unique IDs for each text block.

#### Text Start Part

Indicates the beginning of a text block.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"text-start","id":"msg_68679a454370819ca74c8eb3d04379630dd1afb72306ca5d"}
```

#### Text Delta Part

Contains incremental text content for the text block.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"text-delta","id":"msg_68679a454370819ca74c8eb3d04379630dd1afb72306ca5d","delta":"Hello"}
```

#### Text End Part

Indicates the completion of a text block.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"text-end","id":"msg_68679a454370819ca74c8eb3d04379630dd1afb72306ca5d"}
```

### Reasoning Parts

Reasoning content is streamed using a start/delta/end pattern with unique IDs for each reasoning block.

#### Reasoning Start Part

Indicates the beginning of a reasoning block.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"reasoning-start","id":"reasoning_123"}
```

#### Reasoning Delta Part

Contains incremental reasoning content for the reasoning block.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"reasoning-delta","id":"reasoning_123","delta":"This is some reasoning"}
```

#### Reasoning End Part

Indicates the completion of a reasoning block.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"reasoning-end","id":"reasoning_123"}
```

### Reasoning File Part

Reasoning file parts contain references to files generated as part of reasoning, such as images produced during the reasoning process.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"reasoning-file","url":"data:image/png;base64,iVBOR...","mediaType":"image/png"}
```

### Source Parts

Source parts provide references to external content sources.

#### Source URL Part

References to external URLs.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"source-url","sourceId":"https://example.com","url":"https://example.com"}
```

#### Source Document Part

References to documents or files.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"source-document","sourceId":"https://example.com","mediaType":"file","title":"Title"}
```

### File Part

The file parts contain references to files with their media type.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"file","url":"https://example.com/file.png","mediaType":"image/png"}
```

### Custom Part

Custom parts represent provider-specific content that doesn't fit into the standard part types. The `kind` field identifies the specific custom content type in the format `{provider}.{provider-type}`.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"custom","kind":"openai.compaction","providerMetadata":{"openai":{"itemId":"cmp_123"}}}
```

### Data Parts

Custom data parts allow streaming of arbitrary structured data with type-specific handling.

Format: Server-Sent Event with JSON object where the type includes a custom suffix

Example:
```
data: {"type":"data-weather","data":{"location":"SF","temperature":100}}
```

The `data-*` type pattern allows you to define custom data types that your frontend can handle specifically.

### Error Part

The error parts are appended to the message as they are received.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"error","errorText":"error message"}
```

### Tool Input Start Part

Indicates the beginning of tool input streaming.

The optional `inputEncoding` field specifies how to interpret subsequent input
deltas. When omitted or set to `'json'`, the UI parses the accumulated text as
partial JSON. With `'text'`, the UI uses the accumulated text directly as the
string input. Use `'text'` for raw custom-tool input such as code or HTML.
The encoding is also retained on persisted `input-streaming` tool parts so
streaming can resume correctly.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"tool-input-start","toolCallId":"call_fJdQDqnXeGxTmr4E3YPSR7Ar","toolName":"getWeatherInformation"}
```

### Tool Input Delta Part

Incremental chunks of tool input as it's being generated.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"tool-input-delta","toolCallId":"call_fJdQDqnXeGxTmr4E3YPSR7Ar","inputTextDelta":"San Francisco"}
```

### Tool Input Available Part

Indicates that tool input is complete and ready for execution.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"tool-input-available","toolCallId":"call_fJdQDqnXeGxTmr4E3YPSR7Ar","toolName":"getWeatherInformation","input":{"city":"San Francisco"}}
```

### Tool Approval Request Part

Indicates that a tool call requires approval, or records that the approval decision was made automatically.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"tool-approval-request","toolCallId":"call_fJdQDqnXeGxTmr4E3YPSR7Ar","approvalId":"approval_123","approvalDescriptor":{"scope":"account:delete"},"reason":"Requires operator review"}
```

When `isAutomatic` is omitted, the request expects an explicit approval response
from the client. `reason` is optional and explains why the tool call requires
approval. `approvalDescriptor` is optional opaque metadata for the approval.
When the stream is processed into UI messages, it is available as
`part.approval.descriptor` and is retained through subsequent approval states.

### Tool Approval Response Part

Records the approval decision for a tool call.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"tool-approval-response","approvalId":"approval_123","approved":false,"reason":"User denied the request"}
```

For provider-executed tools, the response can also include `providerExecuted: true`.

### Tool Output Available Part

Contains the result of tool execution.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"tool-output-available","toolCallId":"call_fJdQDqnXeGxTmr4E3YPSR7Ar","output":{"city":"San Francisco","weather":"sunny"}}
```

### Tool Output Denied Part

Indicates that tool execution was denied after the approval flow completed.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"tool-output-denied","toolCallId":"call_fJdQDqnXeGxTmr4E3YPSR7Ar"}
```

### Steering Message Part

Experimental. A user message that was added to the run with [steering](https://ai-sdk.dev/docs/agents/loop-control#steering). It is sent before the `start-step` part of the step that received it, and `Chat` adds it to the assistant message as a `steering-message` part.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"steering-message","id":"steer-1","parts":[{"type":"text","text":"I meant Paris, Texas."}]}
```

### Start Step Part

A part indicating the start of a step.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"start-step"}
```

### Finish Step Part

A part indicating that a step (i.e., one LLM API call in the backend) has been completed.

This part is necessary to correctly process multiple stitched assistant calls, e.g. when calling tools in the backend, and using steps in `Chat` at the same time.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"finish-step"}
```

### Reset Step Part

Removes all message parts received since the most recent `start-step` part. If
there is no step boundary, it removes all parts from the current message. This
is useful when a streamed step is retried and partial output from the failed
attempt must be invalidated before replacement output is sent.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"reset-step"}
```

### Finish Message Part

A part indicating the completion of a message. It can optionally include a `finishReason` and `messageMetadata`.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"finish","finishReason":"stop","messageMetadata":{"totalTokens":123}}
```

`finishReason` must be one of `stop`, `length`, `content-filter`, `tool-calls`, `interrupted`, `error`, or `other`.

### Message Metadata Part

Attaches metadata to the current message. It can be sent at any point during the stream.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"message-metadata","messageMetadata":{"model":"gpt-4o"}}
```

::: info
Metadata from `start`, `message-metadata`, and `finish` parts is merged into
`message.metadata` on the client instead of replacing it. If you pass a
`messageMetadataSchema` to `Chat`, the merged metadata is validated against
it. See [Message Metadata](./message-metadata) for more details.
:::

### Abort Part

Indicates the stream was aborted.

Format: Server-Sent Event with JSON object

Example:
```
data: {"type":"abort","reason":"user cancelled"}
```

### Stream Termination

The stream ends with a special `[DONE]` marker.

Format: Server-Sent Event with literal `[DONE]`

Example:
```
data: [DONE]
```

The data stream protocol is supported by `Chat` and `Completion` and used by default. `Completion` only
reads the `text` and `data` stream parts.

On the backend, pass the `streamText` result's `stream` to `toUIMessageStream` and return it with
`createUIMessageStreamResponse`.

### UI message stream example

```gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { MessageParts, useChat } from 'ember-ai-sdk';

export default class DataChat extends Component {
  @tracked input = '';

  // DefaultChatTransport, POST /api/chat
  chat = useChat(this);

  updateInput = (event: Event) => (this.input = (event.target as HTMLInputElement).value);

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div class="whitespace-pre-wrap">
        {{if (eq message.role "user") "User: " "AI: "}}
        <MessageParts @message={{message}} />
      </div>
    {{/each}}

    <form {{on "submit" this.submit}}>
      <input value={{this.input}} placeholder="Say something..." {{on "input" this.updateInput}} />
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
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

### Testing against the protocol

Since the protocol is plain SSE, component tests can answer a chat request with hand-written chunks; see
[Testing](./testing).
