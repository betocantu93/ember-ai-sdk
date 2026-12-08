# Overview

AI SDK UI is the part of the [AI SDK](https://ai-sdk.dev/docs/ai-sdk-ui) that builds interactive chat,
completion and assistant interfaces. Its core, the `ai` package, is framework-agnostic: it owns the chat
state machine, the transports and the UI message stream protocol. Each framework adds a thin layer that
makes that state reactive. ember-ai-sdk is that layer for Ember.

It gives you the three building blocks of AI SDK UI, as classes with tracked state:

- **[`Chat`](./chatbot)** (`useChat`) streams chat messages, manages messages, status and error state, tool
  calls, data parts and attachments. You keep the input in your component, so it fits any design.
- **[`Completion`](./completion)** (`useCompletion`) handles text completions: it manages the prompt input
  and updates the completion as it streams in.
- **[`StructuredObject`](./object-generation)** (`useObject`) consumes a streamed JSON object and gives you
  the partial object as it is parsed, typed by a schema.

On top of these, ember-ai-sdk adds one Ember-specific piece:
**[`<MessageParts>`](./generative-user-interfaces)**, a component that renders a message's parts with your
components, typed per tool and per data part.

## Classes and `use*` helpers

Every building block exists in two forms. The class is the Svelte and Angular API; the `use*` helper
creates one and ties it to a parent (a component, a service, a route), the way `useChat` ties a chat to a
React component:

```ts
import { Chat, Completion, StructuredObject } from 'ember-ai-sdk';
import { useChat, useCompletion, useObject } from 'ember-ai-sdk';

// a chat you manage yourself
const chat = new Chat({ transport });

// in a component, service or route: stops its request when `this` is destroyed
class MyComponent extends Component {
  chat = useChat(this, { transport });
  completion = useCompletion(this, { api: '/api/completion' });
  object = useObject(this, { api: '/api/notifications', schema });
}
```

`useCompletion` and `useObject` also share state between instances with the same `id` across the app, like
React's `useCompletion` and `useObject`; see [createAIContext](/api/context).

## Framework support

AI SDK UI supports React, Svelte, Vue.js and Angular officially. This is how ember-ai-sdk lines up with them:

| | useChat | useCompletion | useObject | Part renderer |
| --- | --- | --- | --- | --- |
| React `@ai-sdk/react` | `useChat` | `useCompletion` | `useObject` | - |
| Vue.js `@ai-sdk/vue` | `useChat` | `useCompletion` | `useObject` | - |
| Svelte `@ai-sdk/svelte` | `Chat` | `Completion` | `StructuredObject` | - |
| Angular `@ai-sdk/angular` | `Chat` | `Completion` | `StructuredObject` | - |
| Ember `ember-ai-sdk` | `Chat`, `useChat` | `Completion`, `useCompletion` | `StructuredObject`, `useObject` | `<MessageParts>` |

The deliberate differences from the other adapters are listed in
[Differences from upstream](./differences).

## Server side

Nothing on the server is Ember-specific. The routes in this guide are written as plain
`(request: Request) => Response` handlers (`export async function POST(request: Request)`), which is what
Next.js route handlers, Hono, Remix, SvelteKit endpoints and most modern Node servers accept. Use them
with any backend; with a backend in another language, implement the [stream protocol](./stream-protocol).

## Examples

Every upstream UI example (SvelteKit, Nuxt and the Next.js end-to-end app) is ported to Ember and runs live
in these docs against a scripted mock model, so no API key is needed: see [Examples](/examples/).

## API reference

- [`Chat` / `useChat`](/api/chat)
- [`Completion` / `useCompletion`](/api/completion)
- [`StructuredObject` / `useObject`](/api/structured-object)
- [`<MessageParts>`](/api/message-parts)
- [`createAIContext`](/api/context)
