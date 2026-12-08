# Reasoning

The Next.js reasoning chat: the server forwards reasoning (`sendReasoning`), and `reasoning` parts are rendered by their own part component before the answer.

Port of [`ai-e2e-next/app/chat/reasoning`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/reasoning). Guide: [Chatbot: Reasoning](/guide/chatbot#reasoning).

<EmberDemo name="reasoning" height="320px" />

**Try it:** Click a suggestion, or type your own.

## Component

<<< ../../examples/ember/app/examples/reasoning.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/reasoning.ts
