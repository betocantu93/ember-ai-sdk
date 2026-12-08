# useChat with initial messages

The Nuxt initial messages page: the chat starts with two messages (`messages` in `ChatInit`) and uses `createIdGenerator` for client-side message ids.

Port of [`nuxt-openai/pages/use-chat-messages`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-messages). Guide: [Chatbot Message Persistence](/guide/chatbot-message-persistence#message-ids).

<EmberDemo name="use-chat-messages" height="300px" />

**Try it:** Click a suggestion, or type your own; the answer counts the history it received.

## Component

<<< ../../examples/ember/app/examples/use-chat-messages.gts

<<< ../../examples/ember/app/examples/nuxt-shared.ts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/nuxt-chat.ts
