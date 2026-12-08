# Sources

The Next.js sources chat: a provider-executed web search tool, and its results as `source-url` parts, each rendered by a part component.

Port of [`ai-e2e-next/app/chat/sources`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/sources). Guide: [Chatbot: Sources](/guide/chatbot#sources).

<EmberDemo name="sources" height="340px" />

**Try it:** Ask anything; the mock model searches and cites its sources.

## Component

<<< ../../examples/ember/app/examples/sources.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/sources.ts
