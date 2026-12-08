# Chat by id

The same chat with an `id` from the route (`/chat/:id`). The route template keys the component by the id, so navigating between chats creates a new `Chat` for each one. In the docs the demo uses a fixed id.

Port of [`sveltekit-openai/src/routes/chat/[id]`](https://github.com/vercel/ai/tree/main/examples/sveltekit-openai/src/routes/chat/[id]). Guide: [Chatbot Message Persistence](/guide/chatbot-message-persistence).

<EmberDemo name="chat-id" height="360px" />

**Try it:** Click a suggestion, or type your own.

The demo wraps the example component the way the examples app's route does: [`docs/demos/chat-id.gts`](https://github.com/betocantu93/ember-ai-sdk/blob/main/docs/demos/chat-id.gts).

## Component

<<< ../../examples/ember/app/examples/chat.gts

<<< ../../examples/ember/app/templates/chat-id.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/chat.ts
