# useChat with tools

The Nuxt tools page: server-side, client-side and confirmation tools with `onToolCall` and `addToolOutput`, against its own route.

Port of [`nuxt-openai/pages/use-chat-tools`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-tools). Guide: [Chatbot Tool Usage](/guide/chatbot-tool-usage).

<EmberDemo name="use-chat-tools" height="360px" />

**Try it:** Ask "What is the weather in Berlin?" or "Where am I?".

## Component

<<< ../../examples/ember/app/examples/use-chat-tools.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/use-chat-tools.ts
