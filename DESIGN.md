# ember-ai-sdk: design

The AI SDK UI layer (`useChat`, `useCompletion`, `useObject`) for Ember, built on the framework-agnostic
`ai` package the way `@ai-sdk/svelte`, `@ai-sdk/vue` and `@ai-sdk/angular` are.
Design date: 2026-12-08. Status: M0-M7 implemented and verified locally (see section 11); not yet run on GitHub Actions.

Reference checkout: `vercel/ai` at `f6c4ee45ac56e19ef3727024ef03035fa34fec97` (2026-12-08), `ai@7.1.1`,
`@ai-sdk/svelte@5.0.191`, `@ai-sdk/vue@4.0.191`, `@ai-sdk/angular@3.0.191`.
Primary model: **`packages/svelte`** (class-based `Chat`, `Completion`, `StructuredObject`, the closest fit to
Ember classes with tracked state). Where Svelte and React disagree, this document says which one Ember follows.

## 0. Is the port worth it? (checked before building)

- **No existing port.** npm search (`ember-ai-sdk`, `ember ai`, `ember vercel ai`, `ember useChat`) and GitHub
  search find nothing maintained. `ember-ai-chatbot` is an unrelated hosted widget.
- **It is not a pass-through.** `ai`'s `AbstractChat` owns the protocol but asks the framework for a
  `ChatState` (`messages`, `status`, `error`, `pushMessage`, `replaceMessage`, `snapshot`, ...). How that state
  is made reactive decides whether a long conversation re-renders per token (section 3). `Completion` and
  `StructuredObject` are full re-implementations per framework (state, id-sharing, abort), and the part
  renderer (section 4) is an Ember component API with no upstream equivalent in `ai`.

## 1. Verified facts this design rests on

| Fact | Source |
|---|---|
| `AbstractChat` writes every streamed chunk as `state.replaceMessage(index, response.state.message)`, passing **the same mutable message object** each time; `processUIMessageStream` mutates its `parts` in place (`textPart.text += delta`, `parts.push`) | `packages/ai/src/ui/chat.ts` 1380-1415, `process-ui-message-stream.ts` |
| `AbstractChat` calls `state.snapshot(message)` before handing a stored message to the stream processor, which then mutates the result | `chat.ts` 1312, 1335 |
| `ai@7.1.1` exports `AbstractChat`, `ChatState`, `ChatInit`, `callCompletionApi`, `parsePartialJson`, `isDeepEqualData`, `asSchema`, `DefaultChatTransport`, `TextStreamChatTransport`, `simulateReadableStream`; `ai/test` exports `MockLanguageModelV4`, `mockId` | `node_modules/ai/dist/*.d.ts` |
| Upstream adapter tests use `@ai-sdk/test-server/with-vitest` (msw, node-only): `createTestServer`, `TestResponseController`, response kinds `json-value`, `stream-chunks`, `controlled-stream`, `binary`, `error`, `empty` | `@ai-sdk/test-server@2.0.4` tarball |
| `ember-source` 7.4.2 is latest, 6.12 LTS, 7.5 beta; `@ember/reactive/collections` (`trackedArray`, `trackedObject`, per-key/per-index tracking) exists from 6.8 | `npm view`, `types/stable` |
| The current addon blueprint is `@ember/addon-blueprint` 0.23.1 (Vite 8, rollup, TS 6, `ember-tsc`). `@embroider/addon-blueprint` 4.x is the older test-app layout | `npm view`, scaffold output |
| `ember-ai-sdk` is unclaimed on npm | `npm view` 404 |
| Upstream is Apache-2.0; ported tests, examples and adapter code are derivative works | `vercel/ai/LICENSE` |

## 2. Repo layout

```
ember-ai-sdk/
├── packages/ember-ai-sdk/        # the v2 addon (published)
│   ├── src/
│   │   ├── index.ts              # public entry
│   │   ├── chat.ts               # Chat (AbstractChat + EmberChatState)
│   │   ├── reactive-message.ts   # the reconciler (section 3)
│   │   ├── completion.ts         # Completion
│   │   ├── structured-object.ts  # StructuredObject (+ experimental_ alias)
│   │   ├── keyed-store.ts        # id-sharing per owner (section 2.3)
│   │   ├── use.ts                # useChat/useCompletion/useObject(this, ...) lifetime helpers
│   │   └── components/message-parts.gts   # <MessageParts> (section 4)
│   └── tests/
│       ├── helpers/test-server.ts          # browser port of @ai-sdk/test-server (fetch shim, same API)
│       ├── unit/chat-test.ts               # port of svelte chat.svelte.test.ts (same names)
│       ├── unit/completion-test.ts         # port of svelte completion.svelte.test.ts
│       ├── unit/structured-object-test.ts  # port of svelte structured-object.svelte.test.ts
│       ├── integration/use-chat-test.gts   # port of vue use-chat.ui.test.ts + chat.vue.ui.test.tsx (rendered)
│       ├── integration/use-completion-test.gts, use-object-test.gts
│       └── integration/message-parts-test.gts, perf/render-count-test.gts
├── examples/ember/               # "ember-examples": Vite + Embroider app, one route per upstream example
│   └── server/                   # the example API routes (section 6), run in-browser or as Vite middleware
├── docs/                         # VitePress, mirrors ai-sdk.dev "AI SDK UI", live demos via renderComponent
├── tests/playwright/             # e2e over the examples app + docs smoke
└── scripts/parity.mjs            # test-name parity check against the pinned upstream (section 5)
```

### 2.1 Supported Ember

`ember-source >= 6.8` (first LTS with `@ember/reactive/collections`). The addon's own templates import
`on`/`fn`/`eq` rather than using 7.1 keywords, so 7.1 is not the floor; docs and examples use keywords.
Tested with `@embroider/try`: `ember-lts-6.8`, `ember-lts-6.12`, `ember-latest`, `ember-beta`, `ember-alpha`.
Peers: `ember-source >= 6.8`, `@glimmer/component >= 2`. Dependencies: `ai ^7.1.1`,
`@ai-sdk/provider-utils ^5`, `@embroider/addon-shim`, `decorator-transforms`.

### 2.2 Tree-shaking

ESM only, `"sideEffects": false`, no CSS, no app-tree re-exports. `exports`: `.` plus granular
`./chat`, `./completion`, `./structured-object`, `./message-parts`, `./use`. `<MessageParts>` lives in
its own module so a consumer using only `Chat` does not pull `@glimmer/component`. Checked by a consumer
build (M7).

### 2.3 Sharing state by `id`

Upstream shares completion/object state between instances with the same `id`: React through the SWR cache
(global), Svelte through `createAIContext()` (component tree). Ember has no context API; the store is
keyed by **owner**: `useCompletion(this, { id })` / `useObject(this, ...)` share with every other instance
created against the same owner (the app instance, so test isolation is automatic). `new Completion(...)`
without an owner gets a private store, like Svelte without `createAIContext`. Explicit sharing without an
owner: `createAIContext()` returns a context object passed as `options.context`.
`Chat` needs no store: like every adapter, sharing a chat means sharing the instance.

## 3. Reactivity: the streaming bridge

Goal: one token re-renders one text node. Not the message list, not the message, not sibling parts.

`EmberChatState implements ChatState`:

- `status`, `error`, `experimental_queuedMessages`: `@tracked`.
- `messages`: a `trackedArray` of **reactive messages**. A reactive message is a `trackedObject` whose
  `parts` is a `trackedArray` of `trackedObject` parts. Every key is its own tag.
- `pushMessage(m)`: `messages.push(toReactive(m))` (copies; the stream keeps mutating its own object).
- `replaceMessage(i, m)`: **reconciles** instead of replacing. If `messages[i].id === m.id`, it patches the
  existing reactive message: top-level keys and each part's keys are written only when they changed
  (`===` for primitives, `isDeepEqualData` for objects such as tool `input`/`output`, copied on write).
  Parts are matched by index and `type` (+ `toolCallId` for tool parts); a mismatch replaces that one part;
  extra parts are pushed, missing ones spliced. Different id: replace the slot.
- `messages = next` (setter: `chat.messages = ...`, `regenerate`, truncation): keeps the reactive objects
  whose identity is preserved (`slice` of the current array) and converts the rest; then replaces the
  array contents in one write.
- `popMessage()`: `messages.pop()`.
- `snapshot(x)`: a deep plain copy (proxies stripped) for the stream processor to mutate.

As built (following `@ai-sdk/vue`'s `VueChatState`, which the ported Vue tests pin down): the state keeps
an internal plain array that `AbstractChat` reads and writes (it always holds the stream's own message
objects), and a `published` tracked array of reactive messages that the UI reads through
`chat.messages`. Every write marks the index dirty and publishes; publishing patches dirty messages in
place with the reconciler above. With `throttle` (Vue's option name; React's `experimental_throttle`),
publishing is leading-edge plus coalesced to the interval, for pushes as well as patches, and is flushed
before the status becomes `ready`/`error` and before `regenerate()` (the one `AbstractChat` method that
reads the public `messages`). `lastMessage` returns the internal message while a throttled update waits,
because `AbstractChat` decides on its parts.

Consequences: `{{#each chat.messages}}` is not invalidated by tokens (the array is unchanged), the
`<Message>` for the streaming message is not invalidated (its `parts` array only changes on a new part),
and `{{part.text}}` is the only thing that re-evaluates. Measured in `tests/perf/render-count-test.gts`
with a 200-message conversation and a 500-token stream (render counts per component), and in the docs
"Performance" page. Upstream React instead throttles (`experimental_throttle`); Ember does not need it for
granularity but `Chat` accepts `throttle` (Vue's name; `experimental_throttle`, React's, is an alias).

`chat.messages` items are plain-looking objects (proxies): `JSON.stringify`, spreading, `structuredClone`
via `snapshot`, `lastAssistantMessageIsCompleteWithToolCalls({ messages })` all work.
Deliberate difference: they are reactive proxies, not frozen snapshots; treat them as read-only and
change messages through `chat.messages = ...` / `setMessages`.

## 4. Generative UI: `<MessageParts>`

The Ember-specific value: render `message.parts` with components, typed per part.

```gts
import { MessageParts, type PartComponents } from 'ember-ai-sdk/message-parts';

const parts: PartComponents<MyUIMessage> = {
  text: TextPart,                  // @part: TextUIPart
  reasoning: ReasoningPart,        // @part: ReasoningUIPart
  'tool-getWeather': WeatherCard,  // @part: ToolUIPart narrowed to getWeather (input/output typed)
  'data-weather': WeatherData,     // @part: DataUIPart narrowed to 'weather'
  file: FilePart, 'source-url': SourceLink,
  tool: GenericTool,               // fallback for any static tool part
  'dynamic-tool': DynamicTool,
};

<template>
  {{#each this.chat.messages key="id" as |message|}}
    <MessageParts @message={{message}} @components={{parts}} @chat={{this.chat}} as |part index|>
      {{! block = fallback for parts with no component }}
    </MessageParts>
  {{/each}}
</template>
```

- Lookup: exact `type` → category (`tool` for `tool-*`, `data` for `data-*`) → `default` → the block
  (yields `part`, `index`) → nothing (except `text`, which falls back to the bare string).
- Every component gets `@part` (narrowed), `@message`, `@index`, `@chat` (for `addToolOutput`,
  `addToolApprovalResponse`, `sendMessage`).
- `PartComponents<UI_MESSAGE>` is a mapped type over `UI_MESSAGE['parts'][number]['type']`, so a typo in a
  key or a wrong `@part` shape fails `ember-tsc`.
- Parts are iterated by identity, so a new part mounts one component and existing ones are untouched.

## 5. API mapping and parity

| Upstream | Ember | Notes |
|---|---|---|
| `new Chat(init)` (svelte/angular), `useChat` (react/vue) | `new Chat(init)`; `useChat(this, init)` | `useChat` returns the `Chat` and stops it when `this` is destroyed |
| `chat.messages / status / error / id / lastMessage` | same, tracked | `messages` is settable (svelte) |
| `sendMessage, regenerate, stop, resumeStream, clearError, addToolResult, addToolOutput, addToolApprovalResponse, experimental_*queue*` | inherited from `AbstractChat` unchanged | |
| `throttle` (vue) / `experimental_throttle` (react) | `init.throttle` (alias `experimental_throttle`) | section 3 |
| `resume` (react) | `init.resume` | calls `resumeStream()` in a microtask after creation |
| `new Completion(opts)` / `useCompletion` | `new Completion(opts)`; `useCompletion(this, opts)` | `completion`, `input`, `loading`, `error`, `complete`, `handleSubmit`, `stop`, `setCompletion` (react) |
| `new StructuredObject(opts)` / `useObject` / `experimental_useObject` | `new StructuredObject(opts)`; `useObject(this, opts)` (+ `experimental_useObject`) | `object`, `loading`, `error`, `submit`, `stop`, `clear` |
| `createAIContext()` (svelte) | `createAIContext()` | section 2.3 |
| — | `<MessageParts>`, `PartComponents` | section 4 |

Deliberate differences (full list: docs/guide/differences.md): section 2.3 (owner-keyed sharing), section 3 (proxied messages: `structuredClone` of a message throws, use `snapshot`/JSON),
`input` is a tracked property you bind with `{{on "input"}}` (no two-way binding in Ember).

**Tests.** Every upstream test name is ported. `scripts/parity.mjs` reads the pinned upstream test files'
`describe`/`it` names (svelte `chat`, `completion`, `structured-object`; vue `use-chat.ui`, `chat.vue.ui`,
`use-completion.ui`, `use-object.ui`) and the QUnit `module`/`test` names, prints the table below and
`--check` fails CI if a ported name is missing. Type tests (`*.test-d.ts`) are ported as `ember-tsc`-checked
files under `tests/types/`.

| Upstream file | Tests | Ember file | Ported |
|---|---|---|---|
| svelte `chat.svelte.test.ts` | 23 | `tests/unit/chat-test.ts` | 23 |
| svelte `completion.svelte.test.ts` | 11 | `tests/unit/completion-test.gts` | 11 |
| svelte `structured-object.svelte.test.ts` | 16 | `tests/unit/structured-object-test.gts` | 16 |
| vue `use-chat.ui.test.ts` | 15 | `tests/integration/use-chat-test.gts` | 15 |
| vue `chat.vue.ui.test.tsx` | 19 | `tests/integration/chat-ui-test.gts` | 19 |
| vue `use-completion.ui.test.ts` | 8 | `tests/integration/use-completion-test.gts` | 8 |
| vue `use-object.ui.test.tsx` | 16 | `tests/integration/use-object-test.gts` | 16 |
| **total** | **108** | | **108, 0 skipped, all passing** |

Plus Ember-only tests (`MessageParts`, render granularity, `resume`) and type tests ported from the
`*.test-d.ts` files: 123 QUnit tests. Regenerate with `node scripts/parity.mjs`.

## 6. Examples (no API key needed)

Each upstream API route is ported nearly verbatim into `examples/ember/server/` (`streamText(...)
.toUIMessageStreamResponse()`, `streamObject`, tools with `execute`, approvals), with the model replaced by
`mockModel()`, a scripted `MockLanguageModelV4` that streams canned answers with `simulateReadableStream`
and decides tool calls from the prompt. So the real `ai` server code produces the real UI message stream
protocol. The handlers are plain `(Request) => Response` and run:

- in the **browser** through a `fetch` interceptor for `/api/*` (docs on GitHub Pages, static example builds);
- in **`vite dev`** as middleware, so requests show in the network tab. With `OPENAI_API_KEY` set
  (dev only, never in the browser) the middleware uses `@ai-sdk/openai` instead of the mock.

| Upstream example | Ember route | API route | Status |
|---|---|---|---|
| — (Ember original: generative UI showcase) | `/generative-ui` | `/api/generative-ui` | e2e; reasoning, tool, data, source and approval parts, each with its own component |
| sveltekit `chat` | `/chat` | `/api/chat` | ported, e2e |
| sveltekit `chat/[id]` | `/chat/:id` | `/api/chat` | ported |
| sveltekit `completion` | `/completion` | `/api/completion` | ported, e2e |
| sveltekit `structured-object` | `/structured-object` | `/api/structured-object` | ported, e2e |
| nuxt `index` (chat) | `/nuxt-chat` | `/api/nuxt-chat` (upstream `/api/chat`, renamed: ours is sveltekit's) | ported, e2e |
| nuxt `completion` | `/nuxt-completion` | `/api/nuxt-completion` (renamed likewise) | ported, e2e |
| nuxt `use-object` | `/use-object` | `/api/use-object` | ported, e2e |
| nuxt `use-chat-tools` | `/use-chat-tools` | `/api/use-chat-tools` | ported, e2e |
| nuxt `use-chat-attachments` | `/use-chat-attachments` | `/api/nuxt-chat` | ported, e2e |
| nuxt `use-chat-attachments-append` | `/use-chat-attachments-append` | `/api/nuxt-chat` | ported, e2e |
| nuxt `use-chat-messages` | `/use-chat-messages` | `/api/nuxt-chat` | ported, e2e |
| nuxt `use-chat-request` | `/use-chat-request` | `/api/use-chat-request` | ported, e2e |
| nuxt `use-chat-throttle` | `/use-chat-throttle` | `/api/nuxt-chat` | ported, e2e |
| nuxt `server/api/chat-with-vision.ts` | — | — | not ported: no upstream page uses it |
| ai-e2e-next `chat/human-in-the-loop` | `/human-in-the-loop` | `/api/chat/human-in-the-loop` | ported, e2e |
| ai-e2e-next `chat/tool-approval` | `/tool-approval` | `/api/chat/tool-approval` | ported, e2e |
| ai-e2e-next `chat/resume` | `/resume`, `/resume/:id` | `/api/chat/resume`, `GET .../:id/stream` | ported, e2e; in-memory stand-in for `resumable-stream` (limits in `server/util/resumable-stream.ts`) |
| ai-e2e-next `chat/persistence` | `/persistence`, `/persistence/:id` | `/api/chat/persistence` | ported, e2e; store = Map + localStorage |
| ai-e2e-next `chat/reasoning` | `/reasoning` | `/api/chat/reasoning` | ported, e2e |
| ai-e2e-next `chat/sources` | `/sources` | `/api/chat/sources` | ported, e2e; mock plays Anthropic's web search |
| ai-e2e-next `chat/data-ui-parts` | `/data-ui-parts` | `/api/chat/data-ui-parts` | ported, e2e |
| ai-e2e-next `chat/dynamic-tools` | `/dynamic-tools` | `/api/chat/dynamic-tools` | ported, e2e |

Upstream bugs found while porting (kept fixed in our ports, worth reporting upstream by the maintainer):
`await chat.addToolOutput()` inside `onToolCall` deadlocks with `ai` 7 (sveltekit `chat`, nuxt
`use-chat-tools`); the next `resume`/`persistence` routes read `chatId` while `DefaultChatTransport`
sends `id`.

## 7. Docs

VitePress 1.6, mirroring ai-sdk.dev → AI SDK UI for one framework: Overview, Chatbot, Chatbot Message
Persistence, Chatbot Resume Streams, Chatbot Tool Usage, Generative User Interfaces, Completion, Object
Generation, Streaming Custom Data, Error Handling, Transport, Reading UIMessage Streams, Message Metadata,
Stream Protocols; API reference for `Chat`, `Completion`, `StructuredObject`, `MessageParts`,
`useChat/useCompletion/useObject`; Examples (one page per example, live). Demos are mounted with
`renderComponent` and use the in-browser `/api/*` interceptor. Prose avoids double curly braces outside
code fences. `tests/playwright/docs-smoke.mjs` loads every page and fails on console errors or empty demos.
Base `/ember-ai-sdk/` on Pages.

## 8. CI and release

As ember-flow: `ci.yml` (lint, `ember-tsc` for addon/examples/docs demos, publint, parity check, QUnit,
try matrix, Playwright on chromium/firefox/webkit over the examples, docs build + smoke),
`docs.yml` (Pages), `publish.yml` (`npm stage publish --provenance`, environment `release`, GitHub release).
License Apache-2.0 with upstream's notice, because tests, examples and adapter code are ported from it.

## 9. Risks

| Risk | Mitigation |
|---|---|
| `AbstractChat` reads back `state.messages[i]` and passes it to user callbacks / transports; proxies must behave like plain objects | `snapshot` strips proxies; transports only `JSON.stringify`; covered by the ported tests |
| Upstream changes `ChatState` (e.g. new `experimental_*` members) | pin + `ai` peer range; parity script flags new upstream tests |
| `trackedObject` per-key semantics differ across 6.8 → 7.6 | try matrix + render-count tests on each scenario |
| Mock model drifts from real provider behavior | examples can switch to `@ai-sdk/openai` in dev with a key |

## 10. Decisions forced by the ported tests

| Behavior | Decision | Pinned by |
|---|---|---|
| `initialCompletion` / `initialValue` with a shared `id` | only the first instance sets it; later ones read the shared value (React SWR, Vue) | vue `use-completion.ui` "preserves a cleared completion when reusing an id" |
| `StructuredObject.submit` cancellation | abort controller created first, `aborted` re-checked after each state change, an older stream's close doesn't touch a newer submission | vue `use-object.ui` "cancellation" module |
| default `content-type` header | lowercase, so user headers override it instead of duplicating | vue `use-object.ui` "custom transport" |
| `useChat` owner destroyed | stops publishing and aborts the request, does **not** close the transport (it may be shared); `chat.dispose()` (AbstractChat) closes it | vue `use-chat.ui` "transport lifecycle" |
| `Chat` created during render (getter) | initial messages are published without reading tracked state | svelte `chat` "reactivity > should be able to render as a derived" |

Deliberate difference kept: Vue's scope disposal leaves the request running; Ember's destructor aborts it
(a destroyed component should not keep a stream open). Ported tests that close the server stream after
disposal tolerate the aborted stream.

## 11. Milestones

- **M0** scaffold, DESIGN.md. **M1** `Chat` + reconciler + chat tests. **M2** `Completion`, `StructuredObject`,
  `use*`, their tests. **M3** `<MessageParts>` + types + render-count perf test. **M4** examples app + mock
  server + Playwright. **M5** docs + smoke. **M6** CI, try matrix, publish, RELEASE.md. **M7** tree-shaking
  check, polish.
