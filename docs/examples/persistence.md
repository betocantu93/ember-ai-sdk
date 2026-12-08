# Message persistence

The Next.js persistence chat (`/persistence` creates an id and redirects to `/persistence/:id`). The route loads the stored messages and passes them to `useChat` as `messages`; the server saves the conversation in `onFinish`. The in-browser store uses localStorage, so the demo keeps its conversation across reloads.

Port of [`ai-e2e-next/app/chat/persistence`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/persistence). Guide: [Chatbot Message Persistence](/guide/chatbot-message-persistence).

<EmberDemo name="persistence" height="320px" />

**Try it:** Click a suggestion, reload the page, and send another one.

The demo wraps the example component the way the examples app's route does: [`docs/demos/persistence.gts`](https://github.com/betocantu93/ember-ai-sdk/blob/main/docs/demos/persistence.gts).

## Component

<<< ../../examples/ember/app/examples/persistence.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/persistence/route.ts

<<< ../../examples/ember/server/routes/persistence/load.ts
