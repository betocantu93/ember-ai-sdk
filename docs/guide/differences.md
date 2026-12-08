# Differences from Upstream

ember-ai-sdk follows the other AI SDK UI adapters closely: `Chat` is `AbstractChat` from `ai`, every
upstream adapter test is ported, and the examples are the upstream examples. Where Ember's model differs,
this page lists what is different and why. The primary model is `@ai-sdk/svelte` (class-based `Chat`,
`Completion`, `StructuredObject`); where Svelte and React disagree, it says which one Ember follows.

## Classes, and `use*` helpers that take a parent

| Upstream | Ember |
| --- | --- |
| `new Chat(init)` (Svelte, Angular), `useChat(init)` (React, Vue) | `new Chat(init)`, `useChat(this, init)` |
| `new Completion(options)`, `useCompletion(options)` | `new Completion(options)`, `useCompletion(this, options)` |
| `new StructuredObject(options)`, `useObject(options)` | `new StructuredObject(options)`, `useObject(this, options)` |

`useChat` and friends return the instance, not a destructured object: `this.chat.messages`,
`this.chat.sendMessage(...)`. Their first argument is the parent whose lifetime they follow: a component,
a service, a route, or any object you destroy with `destroy()` from `@ember/destroyable`.

React's `useChat({ chat })` (use an existing `Chat`) has no counterpart: to share a chat, share the
instance, e.g. from a service.

## Lifetime: useChat vs dispose

When the parent of a `useChat` is destroyed, `useChat` calls `chat.detach()`: the chat **stops publishing
UI updates and aborts its active request**, but **does not close its transport**, which may be shared by
other chats (a `WebSocketChatTransport` in a service, for example). This matches React and Vue, whose hooks
don't close caller-supplied transports.

`chat.dispose()`, inherited from `AbstractChat`, does more: it stops the chat, stops UI updates **and
closes the transport** (`transport.close()`). Call it yourself when the chat owns its transport
exclusively (see [Transport](./transport#sharing-a-transport-and-its-lifetime)).

`useCompletion` and `useObject` call `stop()` when their parent is destroyed.

In a [resumable stream](./chatbot-resume-streams) setup, the abort on destroy is a disconnect: the server
keeps generating and a new chat can resume the stream.

## Sharing state by `id`

Upstream shares completion and object state between instances with the same `id`: React through the
global SWR cache, Svelte through `createAIContext()` in the component tree. Ember has no component context
API, so the store is keyed by **owner**:

- `useCompletion(this, { id })` and `useObject(this, { id })` share with every other instance created with
  the same `id` against the same owner, the application instance. That is React's behavior, scoped to the
  app, and test isolation is automatic (each test has its own owner).
- `new Completion({ id })` and `new StructuredObject({ id })` without a context get a private store, like
  Svelte without `createAIContext`.
- `createAIContext()` returns a context to pass as `options.context`, to share explicitly without an owner.

What is shared: `completion`, `loading` and `error` of a completion; `object`, `loading` and `error` of an
object. `Completion#input` is per instance.

`Chat` needs no store: as in every adapter, sharing a chat means sharing the instance.

See [createAIContext](/api/context).

## Messages are tracked proxies

`chat.messages` is a tracked array of **reactive proxies** (`trackedObject` messages whose `parts` are
`trackedArray`s of `trackedObject` parts), patched in place as the stream arrives. They are not frozen
snapshots, as in React, and not new objects per update. That is what makes a streamed token re-render one
text node ([Rendering performance](./performance)).

- Treat them as read-only. Mutating `message.parts` yourself is not supported.
- They behave like plain objects: `JSON.stringify`, spreading, `Object.keys`, and helpers such as
  `lastAssistantMessageIsCompleteWithToolCalls({ messages })` work.
- `structuredClone` cannot clone a proxy. To get a plain copy, use `JSON.parse(JSON.stringify(message))`.
- A message keeps its identity while it streams. Compare by `id`, not by `===` against an older snapshot.
- The transport, `onFinish`, `onToolCall` and `sendAutomaticallyWhen` receive the chat's plain internal
  messages, as in the other adapters.

## Changing messages: assign `chat.messages`

There is no `setMessages` function. As in Svelte, `messages` is settable:

```ts
// React: setMessages(messages => messages.filter(m => m.id !== id))
this.chat.messages = this.chat.messages.filter((m) => m.id !== id);
```

Messages you keep keep their identity (and their rendered rows); new ones are converted. There is no
functional-updater form: `chat.messages` is always current, there is no render snapshot to be stale.

## `input` is your tracked property

Ember has no two-way binding. `Chat` has no `input` (as in AI SDK 5+); keep it in a `@tracked` property of
your component and update it from an `input` event with the `on` modifier.

`Completion` has a tracked, writable `input`, and `handleInputChange` to use as the `input` event handler.
React's `setInput` is an assignment: `this.completion.input = value`. `setCompletion` exists, as in React
and Vue, and `completion` is writable too.

## Throttling is optional

React (`throttle` / `experimental_throttle`) and Vue (`throttle`) throttle message updates because each
update re-renders the component. Ember doesn't need it for granularity, since a token re-renders one text
node. `Chat` accepts `throttle` (milliseconds) for parity and for expensive content; it applies to the
published messages only, and the final message is published before the status becomes `ready` or `error`.

`Completion` has no `throttle` option (React has one): its state is a single tracked string.


## Naming

| React | Ember (as Svelte) |
| --- | --- |
| `isLoading` (`useCompletion`, `useObject`) | `loading` |
| `setMessages` | assign `chat.messages` |
| `setInput` (`useCompletion`) | assign `completion.input` |
| `experimental_useObject` | `useObject` (`experimental_useObject` and `Experimental_StructuredObject` are deprecated aliases) |

## Additions

- [`<MessageParts>`](./generative-user-interfaces) and its types (`PartComponents`, `PartSignature`, ...):
  render message parts with components, typed per tool and data part. No upstream adapter has a part
  renderer.
- `chat.detach()`: stop the chat and its UI updates without closing the transport (what `useChat` does on
  destroy).
- `EmberChatState` is exported, for building your own `AbstractChat` subclass on the same reconciler.
