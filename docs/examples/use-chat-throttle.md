# useChat with throttle

The Nuxt throttle page: `throttle: 50` coalesces message updates to at most one every 50 ms; stream processing and callbacks still run per chunk.

Port of [`nuxt-openai/pages/use-chat-throttle`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-throttle). Guide: [Rendering performance](/guide/performance#throttling).

<EmberDemo name="use-chat-throttle" height="300px" />

**Try it:** Click a suggestion and watch the answer arrive in larger steps.

## Component

<<< ../../examples/ember/app/examples/use-chat-throttle.gts

<<< ../../examples/ember/app/examples/nuxt-shared.ts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/nuxt-chat.ts
