# Rendering Performance

A streamed answer arrives as hundreds of small chunks. How each chunk reaches the UI decides whether a long
conversation stays fast. ember-ai-sdk is built so that **one token re-renders one text node**: not the
message list, not the message, not the sibling parts.

## The problem

`AbstractChat` from `ai` owns the protocol. On every streamed chunk it calls
`state.replaceMessage(index, message)` with **the same mutable message object**, which the stream processor
mutates in place (`textPart.text += delta`, `parts.push(...)`).

How an adapter turns that into reactive state decides the cost of a token:

- Store the message as one reactive value, and every chunk invalidates everything that reads the message:
  its row, all of its parts.
- Copy the messages array to trigger an update, and every chunk invalidates the list too: every row is
  checked again.

React's `useChat` re-renders the component that uses it on every chunk, which is why React has
`experimental_throttle` / `throttle`.

## The reconciler

`Chat` uses its own `ChatState`, `EmberChatState`, which keeps two views of the conversation:

- a **plain array** of messages that `AbstractChat` and the transport read and write, exactly as in the other
  adapters (the stream's own mutable objects);
- a **published view**, `chat.messages`: a `trackedArray` of reactive messages. A reactive message is a
  `trackedObject` whose `parts` is a `trackedArray` of `trackedObject` parts. Every key is its own tag.

When `AbstractChat` pushes, replaces or pops a message, the state **reconciles** the published view
instead of replacing it:

- `pushMessage(m)` appends a reactive copy (the stream keeps mutating its own object).
- `replaceMessage(i, m)` patches the existing reactive message when the ids match. Top-level keys and each
  part's keys are written only when they changed: `===` for primitives, `isDeepEqualData` for objects such
  as tool `input` and `output` (copied on write). Parts are matched by index and `type` (plus `toolCallId`
  or `id`); a mismatch replaces that one part, extra parts are pushed, missing parts are spliced. A
  different id replaces the slot.
- Assigning `chat.messages = next` (and `regenerate`, truncation) keeps the reactive objects whose
  identity is preserved, converts the rest, and replaces the array contents in one write.
- `snapshot(x)` gives `AbstractChat` a deep plain copy, with the proxies stripped, for the stream
  processor to mutate.

The consequences:

- The keyed `#each` over `this.chat.messages` is not invalidated by tokens: the array does not change while a
  message streams.
- The row of the streaming message is not invalidated: its `parts` array only changes when a part is added.
- The `part.text` expression of the part being written is the only thing that re-evaluates.
- A tool part moving from `input-available` to `output-available` writes `state` and `output` of the same
  part object; a [part component](./generative-user-interfaces) rendering it stays mounted.
- A data part written again with the same `id` updates its `data` key in place.

`<MessageParts>` iterates parts by identity, so a new part mounts one component and the existing ones are
untouched.

## Measured

`tests/perf/render-count-test.gts` renders a conversation of **200 messages**, sends a message, and
streams an answer of **500 text tokens**. It counts how often each template expression is evaluated, and
records every DOM mutation with a `MutationObserver`:

| | No throttle | `throttle: 50` |
| --- | --- | --- |
| Text updates of the streaming part | 501 (one per token, plus the first render) | 3 |
| Re-evaluations in the 200 earlier messages | 0 | 0 |
| List re-renders | 1 (the new assistant message is appended) | 1 |
| DOM mutations outside the streaming message | 0 | 0 |

The test asserts these: the text of every earlier message is evaluated zero times, only the new message
row renders, the list length is evaluated once, and every DOM mutation is inside the streaming message (or
the single insertion of its row). It runs on every Ember version of the try matrix (6.8 LTS to alpha).

Run it yourself with the addon's test suite (`pnpm test` from the repository root). The test prints its timing as `[perf] throttle=none: 500 tokens over 200 messages in ...ms, 501 text
updates, ... DOM mutations (all inside the streaming message)`.

## Throttling

Because a token costs one text node, you usually don't need a throttle. If rendering the content of a
message is expensive (Markdown parsing, syntax highlighting, math), throttle the updates:

```ts
chat = useChat(this, { throttle: 50 });
```

With a throttle, the first update renders at once, later ones are coalesced until the interval ends, and
the final message is always published before `status` becomes `ready` or `error`. Stream processing and
callbacks (`onData`, `onToolCall`, `onFinish`) still run for every chunk. It is the `throttle` option of
`@ai-sdk/vue` and `@ai-sdk/react`.

## Writing fast templates

The reconciler keeps the cost of a token at one tag. Keep your templates from widening it:

- **Key the message list by id**: `key="id"` on the `#each` over `this.chat.messages`.
- **Read the parts you render, not the whole message**. A helper that takes the message and joins all
  text parts (`textOf message`) re-runs for every token of every part of that message; it is fine for one
  message, but prefer an `#each` over `message.parts`, or `<MessageParts>`, which read one part each.
- **Don't serialize messages in templates** (`JSON.stringify(message)` in a helper reads every key and
  re-runs on every token).
- **Treat `chat.messages` as read-only.** Change the conversation by assigning `chat.messages`; the
  reconciler keeps the identity of the messages you keep, so their rows don't re-render.
- **Expensive derived values**: use `@cached` getters on part components, so they recompute only when
  the keys they read change.
