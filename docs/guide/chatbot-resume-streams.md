# Chatbot Resume Streams

`Chat` can resume an ongoing stream after a page reload or a remount. Use it for long-running generations.

::: warning
In a resumable stream setup, client-side aborts are disconnects. Closing a tab, reloading the page,
destroying the component that owns a `useChat`, or calling `stop()` only closes the current HTTP
connection; it should not cancel the generation. To let users stop a generation, add a stop endpoint
(see [Stop an active resumable stream](#stop-an-active-resumable-stream)).
:::

## How stream resumption works

Stream resumption needs persistence for messages and for active streams. The AI SDK connects to storage,
but you set up the storage yourself.

**The AI SDK and ember-ai-sdk provide:**

- `chat.resumeStream()`, which reconnects to the active stream of the chat;
- access to the outgoing stream through the `consumeSseStream` callback;
- the HTTP requests to your resume endpoint (`DefaultChatTransport`).

**You build:**

- storage to track which stream belongs to each chat;
- storage for the UI message stream itself (e.g. Redis);
- two API endpoints: POST to create streams, GET to resume them;
- the integration with [`resumable-stream`](https://www.npmjs.com/package/resumable-stream) to manage the
  stream storage.

## Prerequisites

1. **The `resumable-stream` package**: the publisher/subscriber mechanism for streams.
2. **A Redis instance**: stores the stream data.
3. **A persistence layer**: tracks which stream id is active for each chat (e.g. a database).

## Implementation

### 1. Client side: resume on creation

Pass `resume: true` (React's `useChat` option): the chat calls `resumeStream()` right after it is created
(in a microtask, so it is safe in a constructor or a getter that runs during render).

```gts
// app/components/chat.gts
import Component from '@glimmer/component';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useChat } from 'ember-ai-sdk';

interface Signature {
  Args: { chatData: { id: string; messages: UIMessage[] }; resume?: boolean };
}

export default class Chat extends Component<Signature> {
  chat = useChat(this, {
    id: this.args.chatData.id,
    messages: this.args.chatData.messages,
    // reconnect to the chat's active stream, if there is one
    resume: this.args.resume,
    transport: new DefaultChatTransport({
      // you must send the id of the chat
      prepareSendMessagesRequest: ({ id, messages }) => ({
        body: { id, message: messages[messages.length - 1] },
      }),
    }),
  });

  <template>{{! your chat UI }}</template>
}
```

::: info
You must send the chat id with each request (see `prepareSendMessagesRequest`).
:::

`resumeStream()` makes a `GET` request to `/api/chat/[id]/stream`. When there is no active stream, the
server answers 204 and nothing happens.

React's `resume` option also reconnects when the page becomes visible again after a network disconnect.
To do the same, call `resumeStream()` from a `visibilitychange` listener (registered in the constructor and
removed with `registerDestructor`) when `chat.status` is `error` after a disconnect.

`DefaultChatTransport` treats resumed streams as full replays by default, as returned by the
`resumable-stream` setup below. On the first `start` chunk, the client resets the interrupted response and
rebuilds it from the replay, so there are no duplicate text, reasoning and step parts. If your resume
endpoint sends only the remaining chunks, set `resumeStreamIsReplay: false`:

```ts
const transport = new DefaultChatTransport({ resumeStreamIsReplay: false });
```

The default transport URL-encodes the chat id as a single path segment. Ids equal to `.` or `..` are
rejected with an `InvalidArgumentError`.

<EmberDemo name="resume" height="380px" />

Send a message, then open another page of these docs and come back while the answer is still streaming:
the demo is destroyed (its request is aborted) and mounted again, and `resumeStream()` reconnects to the
stream that kept running on the (in-browser) server.

### 2. Create the POST handler

The POST handler creates resumable streams with the `consumeSseStream` callback:

```ts
// POST /api/chat
import { readChat, saveChat } from '../util/chat-store';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { openai } from '@ai-sdk/openai';
import { after } from 'next/server'; // or your platform's waitUntil
import { createResumableStreamContext } from 'resumable-stream';

export async function POST(request: Request) {
  const { message, id }: { message: UIMessage | undefined; id: string } = await request.json();

  const chat = await readChat(id);
  const messages = [...chat.messages, message!];

  // clear any previous active stream and save the user message
  saveChat({ id, messages, activeStreamId: null });

  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      generateMessageId: generateId,
      onEnd: ({ messages }) => {
        // clear the active stream when finished
        saveChat({ id, messages, activeStreamId: null });
      },
    }),
    async consumeSseStream({ stream }) {
      const streamId = generateId();

      // create a resumable stream from the SSE stream
      const streamContext = createResumableStreamContext({ waitUntil: after });
      await streamContext.createNewResumableStream(streamId, () => stream);

      // update the chat with the active stream id
      saveChat({ id, activeStreamId: streamId });
    },
  });
}
```

### 3. Implement the GET handler

Create a GET handler at `/api/chat/[id]/stream` that:

1. reads the chat id from the route params;
2. loads the chat to check for an active stream;
3. returns 204 (No Content) if no stream is active;
4. resumes the existing stream if one is found.

```ts
// GET /api/chat/:id/stream
import { readChat } from '../util/chat-store';
import { UI_MESSAGE_STREAM_HEADERS } from 'ai';
import { after } from 'next/server'; // or your platform's waitUntil
import { createResumableStreamContext } from 'resumable-stream';

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const chat = await readChat(params.id);

  if (chat.activeStreamId == null) {
    // no content response when there is no active stream
    return new Response(null, { status: 204 });
  }

  const streamContext = createResumableStreamContext({ waitUntil: after });

  return new Response(await streamContext.resumeExistingStream(chat.activeStreamId), {
    headers: UI_MESSAGE_STREAM_HEADERS,
  });
}
```

::: info
`waitUntil` (Next.js's `after`, Vercel's and Cloudflare's `waitUntil`) lets work continue after the
response is sent, so the stream keeps being written to Redis and a client can reconnect later.
:::

## How it works

### Request lifecycle

1. **Stream creation**: when you send a message, the POST handler generates the answer with `streamText`.
   `consumeSseStream` creates a resumable stream with a unique id and stores it through `resumable-stream`.
2. **Stream tracking**: your persistence layer saves the `activeStreamId` with the chat.
3. **Client reconnection**: when the client reconnects (page reload, a component created again),
   `chat.resumeStream()` sends a GET request to `/api/chat/[id]/stream`.
4. **Stream recovery**: the GET handler checks for an `activeStreamId` and reconnects with
   `resumeExistingStream`. Without an active stream it answers 204.
5. **Completion cleanup**: when the stream finishes, `onEnd` clears the `activeStreamId`.

## Customize the resume endpoint

By default, `resumeStream()` sends a GET request to `/api/chat/[id]/stream`. Change the endpoint, the
credentials and the headers with `prepareReconnectToStreamRequest`. It receives the original, unencoded
id; the returned `api` is used verbatim, so encode and validate ids yourself:

```ts
chat = useChat(this, {
  id: this.args.chatData.id,
  messages: this.args.chatData.messages,
  transport: new DefaultChatTransport({
    prepareReconnectToStreamRequest: ({ id }) => ({
      api: `/api/chat/${encodeURIComponent(id)}/stream`,
      // or: `/api/streams/${encodeURIComponent(id)}/resume`, `/api/resume-chat?id=...`
      credentials: 'include', // include cookies/auth
      headers: { Authorization: 'Bearer token', 'X-Custom-Header': 'value' },
    }),
  }),
});
```

This lets you match your existing API routes, add query parameters, and integrate with other backends.

## Stop an active resumable stream

`chat.stop()` aborts the current client request. In a resumable setup, that abort is a disconnect, not a
request to stop the generation: the server keeps the stream running so a client can reconnect with
`resumeStream()`. If your Stop button only calls `chat.stop()`, the model request keeps running.

To support an explicit Stop button, create a stop endpoint that accepts the current assistant message,
persists it, cancels the work that produces the stream, and clears the active stream record.

### Client side: send the current assistant message

```gts
stop = () => {
  const lastMessage = this.chat.messages.at(-1);
  const assistantMessage = lastMessage?.role === 'assistant' ? lastMessage : undefined;
  const { id, activeStreamId } = this.args.chatData;

  void fetch(`/api/chat/${encodeURIComponent(id)}/stop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // JSON.stringify works on the tracked message proxies
    body: JSON.stringify(assistantMessage || activeStreamId ? { assistantMessage, activeStreamId } : {}),
  });
  void this.chat.stop();
};

<template>
  <button type="button" {{on "click" this.stop}}>Stop</button>
</template>
```

The stop request tells the server to cancel the work; `chat.stop()` stops the client from reading more
chunks.

### Server side: stop the active work and clear the stream

The stop endpoint should:

1. load the chat and read its `activeStreamId`;
2. persist the assistant snapshot if one was sent;
3. cancel the work that is producing the stream;
4. clear `activeStreamId` only if it still points to the same stream.

```ts
// POST /api/chat/:id/stop
import { readChat, saveChat } from '../util/chat-store';
import type { UIMessage } from 'ai';

type StopRequest = { activeStreamId?: string | null; assistantMessage?: UIMessage };

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const chat = await readChat(params.id);

  if (chat.activeStreamId == null) return Response.json({ success: true });

  const activeStreamId = chat.activeStreamId;
  const body = (await request.json().catch(() => ({}))) as StopRequest;

  if (body.activeStreamId != null && body.activeStreamId !== activeStreamId) {
    return Response.json({ success: true });
  }

  if (body.assistantMessage) {
    await saveAssistantSnapshot({ chatId: params.id, message: body.assistantMessage });
  }

  await markStreamAsStopped(activeStreamId);
  await cancelActiveWork(activeStreamId);

  const latestChat = await readChat(params.id);
  if (latestChat.activeStreamId === activeStreamId) {
    await saveChat({ id: params.id, activeStreamId: null });
  }

  return Response.json({ success: true });
}
```

`markStreamAsStopped` and `cancelActiveWork` depend on your backend: close the stored stream and abort the
model request, cancel a workflow run, or cancel a job. Persist the assistant snapshot as an insert or
merge, so an older client snapshot does not overwrite a newer server-written message.

### Keep navigation separate from stop

Do not call the stop endpoint from teardown code: `willDestroy`, a `registerDestructor` callback, or a
route's `deactivate`. Leaving a page is a disconnect; the stream should stay resumable. `useChat` already
does the right thing when its component is destroyed: it aborts the request (see
[Differences](./differences#lifetime-usechat-vs-dispose)) without telling the server to stop.

Only call the stop endpoint for an explicit user action. After a user stops a stream, don't reconnect
automatically until they send another message or retry.

## Important considerations

- **Stream expiration**: streams in Redis expire after a set time (configurable in `resumable-stream`).
- **Multiple clients**: several clients can connect to the same stream.
- **Error handling**: without an active stream, the GET handler answers 204.
- **Security**: authenticate and authorize both creating and resuming streams.
- **Race conditions**: clear the `activeStreamId` when starting a new stream, so an outdated stream is not
  resumed.

## Example

The [resume example](/examples/resume) ports the Next.js end-to-end app's resumable chat. Its server
uses an in-memory stand-in for `resumable-stream`, so it runs in the browser:

<<< ../../examples/ember/server/routes/resume/route.ts

<<< ../../examples/ember/server/routes/resume/stream.ts
