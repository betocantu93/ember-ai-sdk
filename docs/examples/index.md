# Examples

Start with the [Generative UI showcase](./generative-ui): a travel assistant whose answers stream weather
cards, an itinerary that fills in as it is drafted, sources and a booking that waits for your approval.

<EmberDemo name="generative-ui" height="600px" />

Every upstream AI SDK UI example (the SvelteKit and Nuxt examples, and the chats of the Next.js end-to-end
app) is ported to Ember in [`examples/ember`](https://github.com/betocantu93/ember-ai-sdk/tree/main/examples/ember),
one route per example.

The server routes are the upstream routes, with the model replaced by a scripted mock model: a
`MockLanguageModelV4` that streams canned answers and decides tool calls from the prompt. The real `ai`
server code (`streamText`, tools, approvals, `createUIMessageStream`) produces the real UI message stream.
In these docs the routes run in your browser, behind a `fetch` interceptor for `/api/*`: no server and no
API key. With `pnpm dev`, they run as Vite middleware instead (and use OpenAI when `OPENAI_API_KEY` is set).

| Example | Ported from | Shows |
| --- | --- | --- |
| [**Generative UI showcase**](./generative-ui) | none: an Ember original | reasoning, tool, data, source and approval parts, each rendered by its own component |
| [Chat with tools](./chat) | [`sveltekit-openai/src/routes/chat`](https://github.com/vercel/ai/tree/main/examples/sveltekit-openai/src/routes/chat) | server, client and confirmation tools |
| [Chat by id](./chat-id) | [`sveltekit-openai/src/routes/chat/[id]`](https://github.com/vercel/ai/tree/main/examples/sveltekit-openai/src/routes/chat/[id]) | a chat per route id |
| [Chat (Nuxt)](./nuxt-chat) | [`nuxt-openai/pages/index.vue`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/index.vue) | stop, retry |
| [Completion](./completion) | [`sveltekit-openai/src/routes/completion`](https://github.com/vercel/ai/tree/main/examples/sveltekit-openai/src/routes/completion) | autocomplete with `Completion` |
| [Completion (Nuxt)](./nuxt-completion) | [`nuxt-openai/pages/completion`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/completion) | a completion form, text stream |
| [Structured object](./structured-object) | [`sveltekit-openai/src/routes/structured-object`](https://github.com/vercel/ai/tree/main/examples/sveltekit-openai/src/routes/structured-object) | `useObject` with a shared schema |
| [useObject](./use-object) | [`nuxt-openai/pages/use-object`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-object) | loading, stop, clear |
| [useChat with tools](./use-chat-tools) | [`nuxt-openai/pages/use-chat-tools`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-tools) | `onToolCall`, `addToolOutput` |
| [useChat with attachments](./use-chat-attachments) | [`nuxt-openai/pages/use-chat-attachments`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-attachments) | `FileList` attachments |
| [useChat attachments (append)](./use-chat-attachments-append) | [`nuxt-openai/pages/use-chat-attachments-append`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-attachments-append) | file parts |
| [useChat with initial messages](./use-chat-messages) | [`nuxt-openai/pages/use-chat-messages`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-messages) | initial messages, `generateId` |
| [useChat custom request](./use-chat-request) | [`nuxt-openai/pages/use-chat-request`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-request) | `prepareSendMessagesRequest` |
| [useChat with throttle](./use-chat-throttle) | [`nuxt-openai/pages/use-chat-throttle`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-throttle) | `throttle` |
| [Human in the loop](./human-in-the-loop) | [`ai-e2e-next/app/chat/human-in-the-loop`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/human-in-the-loop) | confirmation with `addToolOutput`, `tool` part component |
| [Tool approval](./tool-approval) | [`ai-e2e-next/app/chat/tool-approval`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/tool-approval) | `addToolApprovalResponse` in a part component |
| [Resumable streams](./resume) | [`ai-e2e-next/app/chat/resume`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/resume) | `resumeStream()`, `consumeSseStream` |
| [Message persistence](./persistence) | [`ai-e2e-next/app/chat/persistence`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/persistence) | loading and saving chats |
| [Reasoning](./reasoning) | [`ai-e2e-next/app/chat/reasoning`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/reasoning) | `reasoning` part component |
| [Sources](./sources) | [`ai-e2e-next/app/chat/sources`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/sources) | `source-url` part component |
| [Data UI parts](./data-ui-parts) | [`ai-e2e-next/app/chat/data-ui-parts`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/data-ui-parts) | `data-weather` part component |
| [Dynamic tools](./dynamic-tools) | [`ai-e2e-next/app/chat/dynamic-tools`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/dynamic-tools) | `dynamic-tool` part component |

Run them locally:

```sh
pnpm install
pnpm dev   # builds the addon in watch mode and starts the examples app
```
