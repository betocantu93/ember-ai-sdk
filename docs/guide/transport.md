# Transport

The transport decides how `Chat` sends messages to your API and how it reads the responses. Use it for
custom authentication, other protocols such as WebSockets, or backend integrations.

Transports come from `ai` and work with `Chat` unchanged.

## Default transport

By default, `Chat` sends HTTP POST requests to `/api/chat`:

```ts
import { useChat } from 'ember-ai-sdk';

// uses the default HTTP transport
chat = useChat(this);
```

This is the same as:

```ts
import { DefaultChatTransport } from 'ai';

chat = useChat(this, {
  transport: new DefaultChatTransport({ api: '/api/chat' }),
});
```

## Custom transport configuration

Configure the default transport:

```ts
chat = useChat(this, {
  transport: new DefaultChatTransport({
    api: '/api/custom-chat',
    headers: {
      Authorization: 'Bearer your-token',
      'X-API-Version': '2024-01',
    },
    credentials: 'include',
  }),
});
```

### Dynamic configuration

Options can be functions, called for every request. Use them for tokens that are refreshed or values that
change at runtime, such as a service's state:

```ts
export default class Chat extends Component {
  @service declare session: SessionService;

  chat = useChat(this, {
    transport: new DefaultChatTransport({
      api: '/api/chat',
      headers: () => ({
        Authorization: `Bearer ${this.session.token}`,
        'X-User-ID': this.session.userId,
      }),
      body: () => ({
        sessionId: this.session.id,
        preferences: this.session.preferences,
      }),
      credentials: () => 'include',
    }),
  });
}
```

### Request transformation

Transform requests before they are sent:

```ts
chat = useChat(this, {
  transport: new DefaultChatTransport({
    api: '/api/chat',
    prepareSendMessagesRequest: ({ id, messages, trigger, messageId }) => ({
      headers: { 'X-Session-ID': id },
      body: {
        messages: messages.slice(-10), // only send the last 10 messages
        trigger,
        messageId,
      },
    }),
  }),
});
```

`messages` here are plain objects, not the tracked proxies of `chat.messages`: `Chat` keeps a plain
copy of the conversation for `AbstractChat` and the transport, and publishes it to the tracked view.

## Sharing a transport and its lifetime

The code that creates a transport owns it. A transport can be shared by several chats (a WebSocket
connection, for example), so destroying the component that owns a `useChat` does **not** close its
transport: `useChat` stops the chat's request and stops updating the UI (`chat.detach()`).

To close the transport too, call `chat.dispose()` (inherited from `AbstractChat`): it stops the chat and
calls `transport.close()`. Do that when the chat owns its transport exclusively:

```ts
import { registerDestructor } from '@ember/destroyable';
import { Chat } from 'ember-ai-sdk';
import { WebSocketChatTransport } from 'ai';

export default class SupportChat extends Component {
  chat = new Chat({ transport: new WebSocketChatTransport({ url: '/api/chat' }) });

  constructor(owner: Owner, args: object) {
    super(owner, args);
    // this chat owns its socket: close it with the component
    registerDestructor(this, () => void this.chat.dispose());
  }
}
```

For a shared transport, put it in a service, let each component use `useChat`, and close the transport in
the service's `willDestroy`. See [Differences](./differences#lifetime-usechat-vs-dispose).

## WebSocket transport

Use `WebSocketChatTransport` when chat turns should share a persistent WebSocket connection instead of one
HTTP request per turn, e.g. for chats with frequent client-side tool results:

```ts
// app/services/chat-socket.ts
import Service from '@ember/service';
import { WebSocketChatTransport } from 'ai';

export default class ChatSocketService extends Service {
  transport = new WebSocketChatTransport({
    url: '/api/chat',
    params: () => ({ token: getShortLivedToken() }),
  });

  willDestroy() {
    super.willDestroy();
    this.transport.close();
  }
}
```

```ts
// a component
@service declare chatSocket: ChatSocketService;

chat = useChat(this, { transport: this.chatSocket.transport });
```

The transport multiplexes requests by `requestId`, validates incoming `UIMessageChunk` values, forwards
aborts to the server, and reuses the open socket for later turns. HTTP and HTTPS URLs are converted to WS
and WSS.

Your WebSocket server must implement the
[`WebSocketChatTransport` protocol](https://ai-sdk.dev/docs/reference/ai-sdk-ui/websocket-chat-transport#wire-protocol).

::: info
Browser WebSocket APIs cannot set arbitrary handshake headers. The `headers` option is sent inside each
request frame. Authenticate the handshake with secure cookies, a short-lived query parameter, or a
subprotocol, and validate the origin and every frame on the server.
:::

`sendAutomaticallyWhen` still starts a new chat turn after the previous stream finishes; it doesn't send
tool results into an active generation. If the socket closes during a response, the active stream errors,
and a later send opens a new connection. Requests are not replayed automatically.
`reconnectToStream` (`chat.resumeStream()`) requests a complete replay of the retained response.

## Direct agent transport

To talk to an [Agent](https://ai-sdk.dev/docs/reference/ai-sdk-core/agent) without HTTP, use
`DirectChatTransport`. It calls the agent's `stream()` method in-process. That is useful for:

- **testing**: chat components without network requests (see [Testing](./testing));
- **single-process applications**: desktop apps (Electron, Tauri) where the UI and the agent run together;
- **prototyping**: an agent in the browser with a client-side provider.

```ts
import { DirectChatTransport, ToolLoopAgent } from 'ai';
import { openai } from '@ai-sdk/openai';

const agent = new ToolLoopAgent({
  model: openai('gpt-4o'),
  instructions: 'You are a helpful assistant.',
  tools: { weather: weatherTool },
});

chat = useChat(this, {
  transport: new DirectChatTransport({ agent }),
});
```

::: warning
In a browser, an agent with a provider needs that provider's API key. Never ship a key to users: use
`DirectChatTransport` in the browser only with a mock model or a key the user provides.
:::

### How it works

Unlike `DefaultChatTransport`, `DirectChatTransport`:

1. validates the incoming UI messages;
2. converts them to model messages with `convertToModelMessages`;
3. calls the agent's `stream()` method;
4. returns the result as a UI message stream with `toUIMessageStream()`.

### Configuration options

```ts
const transport = new DirectChatTransport({
  agent,
  // options passed to the agent
  options: { customOption: 'value' },
  // what is sent to the client
  sendReasoning: true,
  sendSources: true,
});
```

::: info
`DirectChatTransport` does not support stream reconnection: there is no server-side stream. Its
`reconnectToStream()` always returns `null`.
:::

## Text stream transport

`TextStreamChatTransport` reads plain text responses (see [Stream Protocols](./stream-protocol)):

```ts
import { TextStreamChatTransport } from 'ai';

chat = useChat(this, {
  transport: new TextStreamChatTransport({ api: '/api/chat' }),
});
```

## Building custom transports

A transport implements the `ChatTransport` interface: `sendMessages` returns a
`ReadableStream<UIMessageChunk>`, `reconnectToStream` returns one or `null`, and the optional `close`
releases resources. A minimal transport that calls a function instead of `fetch`:

```ts
import type { ChatTransport, UIMessage, UIMessageChunk } from 'ai';

export class FunctionChatTransport<UI_MESSAGE extends UIMessage> implements ChatTransport<UI_MESSAGE> {
  constructor(
    private send: (messages: UI_MESSAGE[], signal?: AbortSignal) => ReadableStream<UIMessageChunk>,
  ) {}

  sendMessages: ChatTransport<UI_MESSAGE>['sendMessages'] = async ({ messages, abortSignal }) =>
    this.send(messages, abortSignal);

  reconnectToStream: ChatTransport<UI_MESSAGE>['reconnectToStream'] = async () => null;
}
```

To see how the built-in transports handle requests, responses and errors, read their source:

- [DefaultChatTransport](https://github.com/vercel/ai/blob/main/packages/ai/src/ui/default-chat-transport.ts):
  the default HTTP transport;
- [HttpChatTransport](https://github.com/vercel/ai/blob/main/packages/ai/src/ui/http-chat-transport.ts):
  the base HTTP transport;
- [ChatTransport](https://github.com/vercel/ai/blob/main/packages/ai/src/ui/chat-transport.ts): the
  interface.
