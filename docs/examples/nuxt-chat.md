# Chat (Nuxt)

The Nuxt index page: a basic chat with a Stop button while the answer streams and a Retry button (`regenerate()`) on errors.

Port of [`nuxt-openai/pages/index.vue`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/index.vue). Guide: [Chatbot](/guide/chatbot).

<EmberDemo name="nuxt-chat" height="340px" />

**Try it:** Click a suggestion, or type your own.

## Component

<<< ../../examples/ember/app/examples/nuxt-chat.gts

<<< ../../examples/ember/app/examples/nuxt-shared.ts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/nuxt-chat.ts
