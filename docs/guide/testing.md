# Testing

Components that use `Chat`, `Completion` or `StructuredObject` are tested like any Ember component: render
them with `@ember/test-helpers`, interact, and assert on the DOM. The only question is where the streamed
answer comes from. This page shows three ways, from the simplest to the most realistic, and how to test the
server side.

## Waiting for the stream

`settled()` waits for Ember's run loop, timers and test waiters; it does not wait for a `fetch` or a
`ReadableStream`. After sending a message, wait for the state you expect with `waitUntil` or `waitFor`:

```ts
import { click, fillIn, find, render, waitFor, waitUntil } from '@ember/test-helpers';

await fillIn('input', 'What is the weather in Berlin?');
await click('button[type="submit"]');

// wait for a DOM state ...
await waitFor('[data-testid="message-assistant"]');
// ... or for the chat to finish
await waitUntil(() => find('[data-testid="status"]')?.textContent === 'ready', { timeout: 5000 });
```

If the test holds the chat (`new Chat(...)` in the test, passed as an argument), wait on its state
directly: `await waitUntil(() => chat.status === 'ready')`.

## 1. A mock transport

A `ChatTransport` is two functions that return streams of `UIMessageChunk`s. A test transport needs no
network and no SSE: hand it the chunks the answer should contain. `simulateReadableStream` from `ai`
streams them with optional delays:

```ts
// tests/helpers/mock-transport.ts
import { simulateReadableStream, type ChatTransport, type UIMessage, type UIMessageChunk } from 'ai';

export function mockTransport(chunks: UIMessageChunk[]): ChatTransport<UIMessage> & { calls: UIMessage[][] } {
  const calls: UIMessage[][] = [];
  return {
    calls,
    sendMessages: async ({ messages }) => {
      calls.push(messages);
      return simulateReadableStream({ chunks, chunkDelayInMs: 0 });
    },
    reconnectToStream: async () => null,
  };
}

/** The chunks of a plain text answer. */
export function textAnswer(text: string): UIMessageChunk[] {
  return [
    { type: 'start', messageId: 'answer' },
    { type: 'text-start', id: 't' },
    ...text.split(' ').map((word, i): UIMessageChunk => ({ type: 'text-delta', id: 't', delta: (i ? ' ' : '') + word })),
    { type: 'text-end', id: 't' },
    { type: 'finish' },
  ];
}
```

Pass the chat to the component (or make the transport injectable through a service), so the test can
replace it:

```gts
// tests/integration/components/chat-test.gts
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, fillIn, render, waitUntil } from '@ember/test-helpers';
import { Chat } from 'ember-ai-sdk';
import ChatView from 'my-app/components/chat-view';
import { mockTransport, textAnswer } from '../../helpers/mock-transport';

module('Integration | Component | chat-view', function (hooks) {
  setupRenderingTest(hooks);

  test('it streams the answer', async function (assert) {
    const transport = mockTransport(textAnswer('Sunny in Berlin.'));
    const chat = new Chat({ transport });

    await render(<template><ChatView @chat={{chat}} /></template>);
    await fillIn('input', 'Weather in Berlin?');
    await click('button[type="submit"]');
    await waitUntil(() => chat.status === 'ready');

    assert.dom('[data-testid="message-assistant"]').hasText('Sunny in Berlin.');
    assert.deepEqual(transport.calls[0]?.at(-1)?.parts, [{ type: 'text', text: 'Weather in Berlin?' }]);
  });
});
```

The same chunks drive tool parts, data parts and approvals: `tool-input-available`,
`tool-output-available`, `data-weather`, `tool-approval-request` (see [Stream Protocols](./stream-protocol)).
This is the fastest way to test a [part component](./generative-user-interfaces) in each of its states.

For a part component alone, you don't need a chat at all: render `<MessageParts>` with a literal message:

```gts
test('the weather card shows the temperature', async function (assert) {
  const message: MyMessage = {
    id: 'm1',
    role: 'assistant',
    parts: [
      {
        type: 'tool-getWeather',
        toolCallId: 't1',
        state: 'output-available',
        input: { city: 'Berlin' },
        output: { temperature: 21 },
      },
    ],
  };

  await render(<template><MessageParts @message={{message}} @components={{parts}} /></template>);

  assert.dom('.weather-card').hasText('Berlin 21°');
});
```

## 2. A mock fetch

To keep `DefaultChatTransport` (and test your `prepareSendMessagesRequest`, headers and body), give the
transport a `fetch` that answers with an SSE response. `Completion` and `StructuredObject` take a `fetch`
option too:

```ts
import { DefaultChatTransport, UI_MESSAGE_STREAM_HEADERS, type UIMessageChunk } from 'ai';

function sse(chunks: UIMessageChunk[]): Response {
  const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('');
  return new Response(body, { headers: UI_MESSAGE_STREAM_HEADERS });
}

const requests: Request[] = [];
const chat = new Chat({
  transport: new DefaultChatTransport({
    api: '/api/chat',
    fetch: async (input, init) => {
      requests.push(new Request(input, init));
      return sse(textAnswer('Hello!'));
    },
  }),
});

// later: assert on the request
const body = await requests[0]!.json();
assert.strictEqual(body.messages.length, 1);
```

## 3. A test server

When the component creates its own `useChat` (the common case) and you don't want to change it for tests,
intercept `fetch` for the routes it calls. That is what the upstream adapters' tests do with
`@ai-sdk/test-server` (msw, Node only). ember-ai-sdk's own tests use a browser port of it with the same
API: [`tests/helpers/test-server.ts`](https://github.com/betocantu93/ember-ai-sdk/blob/main/packages/ember-ai-sdk/tests/helpers/test-server.ts).
It is a single file with no dependencies; copy it into your app's `tests/helpers/` (it is Apache-2.0, like
the rest of the project).

`createTestServer` takes the routes to answer, `setupTestServer` replaces `globalThis.fetch` for those
URLs before each test and restores it after:

```gts
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, fillIn, find, render, waitFor, waitUntil } from '@ember/test-helpers';
import { createTestServer, setupTestServer, TestResponseController } from '../helpers/test-server';
import ChatComponent from 'my-app/components/chat';

const server = createTestServer({ '/api/chat': {} });

const chunk = (part: object) => `data: ${JSON.stringify(part)}\n\n`;

module('Integration | Component | chat', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);

  test('it renders the answer', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        chunk({ type: 'start', messageId: 'a1' }),
        chunk({ type: 'text-start', id: '0' }),
        chunk({ type: 'text-delta', id: '0', delta: 'Hello, world.' }),
        chunk({ type: 'text-end', id: '0' }),
        chunk({ type: 'finish' }),
      ],
    };

    await render(<template><ChatComponent /></template>);
    await fillIn('input', 'hi');
    await click('button[type="submit"]');
    await waitFor('[data-testid="message-assistant"]');

    assert.dom('[data-testid="message-assistant"]').hasText('AI: Hello, world.');
    assert.deepEqual((await server.calls[0]!.requestBodyJson).messages.at(-1).parts, [
      { type: 'text', text: 'hi' },
    ]);
  });
});
```

Response kinds:

| `type` | Answers with |
| --- | --- |
| `stream-chunks` | `chunks` (strings), as a stream |
| `controlled-stream` | the chunks a `TestResponseController` writes during the test |
| `json-value` | `body` as JSON |
| `binary` | `body` bytes |
| `error` | `status` (default 500) and `body` text |
| `empty` | no body, `status` (default 200) |

`response` can also be an array (one response per call) or a function of `{ callNumber }`.
`server.calls` records each request: `requestBodyJson`, `requestHeaders`, `requestCredentials`,
`requestBodyMultipart`.

### Controlling the stream

A `controlled-stream` lets the test decide when each chunk arrives, to assert intermediate states (status
`streaming`, a Stop button, a tool part in `input-available`):

```ts
test('it shows a stop button while streaming', async function (assert) {
  const controller = new TestResponseController();
  server.urls['/api/chat'].response = { type: 'controlled-stream', controller };

  await render(<template><ChatComponent /></template>);
  await fillIn('input', 'hi');
  await click('button[type="submit"]');

  await controller.write(chunk({ type: 'start', messageId: 'a1' }));
  await controller.write(chunk({ type: 'text-start', id: '0' }));
  await controller.write(chunk({ type: 'text-delta', id: '0', delta: 'Hel' }));
  await waitFor('[data-testid="stop"]');
  assert.dom('[data-testid="message-assistant"]').hasText('AI: Hel');

  await controller.write(chunk({ type: 'text-delta', id: '0', delta: 'lo' }));
  await controller.write(chunk({ type: 'text-end', id: '0' }));
  await controller.close();
  await waitUntil(() => !find('[data-testid="stop"]'));
  assert.dom('[data-testid="message-assistant"]').hasText('AI: Hello');
});
```

### Errors

Answer with an error response to test your error UI:

```ts
server.urls['/api/chat'].response = { type: 'error', status: 500, body: 'Something went wrong' };

await fillIn('input', 'hi');
await click('button[type="submit"]');
await waitFor('[data-testid="error"]');
```

Or end a stream with an error chunk: `chunk({ type: 'error', errorText: 'Model overloaded' })`.

### Completion and object

The same server answers `Completion` and `StructuredObject`. A completion reads the data protocol by
default (`text-delta` chunks) or plain text with `streamProtocol: 'text'`; an object reads plain JSON text:

```ts
const server = createTestServer({ '/api/completion': {}, '/api/notifications': {} });

server.urls['/api/completion'].response = {
  type: 'stream-chunks',
  chunks: [chunk({ type: 'text-start', id: '0' }), chunk({ type: 'text-delta', id: '0', delta: 'Hello' })],
};

server.urls['/api/notifications'].response = {
  type: 'stream-chunks',
  chunks: ['{"notifications":[{"name":"Ada",', '"message":"Hi"}]}'],
};
```

## Lifetime in tests

`useChat(this, ...)`, `useCompletion(this, ...)` and `useObject(this, ...)` stop their requests when the
component is destroyed, which a rendering test does after each test. A stream that is still open when the
test ends is aborted; nothing leaks into the next test.

Completions and objects created with `useCompletion(this, { id })` / `useObject(this, { id })` share state
by `id` per owner. Each test gets a new owner, so shared state does not leak between tests either.

## Server side: `MockLanguageModelV4`

Route handlers are plain `(request: Request) => Response` functions, so test them without a server: call
them with a `Request` and read the `Response`. Replace the model with `MockLanguageModelV4` from `ai/test`
and stream its output with `simulateReadableStream`:

```ts
// server/routes/chat.test.ts (vitest)
import { readUIMessageStream, simulateReadableStream, uiMessageChunkSchema, parseJsonEventStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { expect, it } from 'vitest';
import { createChatHandler } from './chat';

it('streams the answer as UI message chunks', async () => {
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'stream-start', warnings: [] },
          { type: 'text-start', id: 't' },
          { type: 'text-delta', id: 't', delta: 'Hello' },
          { type: 'text-delta', id: 't', delta: ', world.' },
          { type: 'text-end', id: 't' },
          {
            type: 'finish',
            finishReason: { unified: 'stop', raw: undefined },
            usage: {
              inputTokens: { total: 3, noCache: 3, cacheRead: undefined, cacheWrite: undefined },
              outputTokens: { total: 10, text: 10, reasoning: undefined },
            },
          },
        ],
      }),
    }),
  });

  // the handler takes its model as a parameter, so tests can pass the mock
  const POST = createChatHandler(model);
  const response = await POST(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      body: JSON.stringify({ messages: [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: 'hi' }] }] }),
    }),
  );

  const chunks = parseJsonEventStream({ stream: response.body!, schema: uiMessageChunkSchema }).pipeThrough(
    new TransformStream({ transform: (result, controller) => result.success && controller.enqueue(result.value) }),
  );
  let last;
  for await (const message of readUIMessageStream({ stream: chunks })) last = message;

  expect(last?.parts).toContainEqual(expect.objectContaining({ type: 'text', text: 'Hello, world.' }));
});
```

`mockId` from `ai/test` gives deterministic ids. The examples app's mock model
(`examples/ember/server/mock-model.ts`) builds on the same pieces: a scripted `MockLanguageModelV4` that
decides tool calls from the prompt. Every demo in these docs runs on it.

### End-to-end

Because the example routes are plain handlers, the examples app also answers `/api/*` in the browser with
the mock model, and `tests/playwright` drives the real app (and these docs) without an API key. The same
setup works for your app: install a `fetch` interceptor that routes `/api/*` to your handlers with a
mock model, in development or in Playwright.
