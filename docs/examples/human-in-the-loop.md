# Human in the loop

The Next.js human-in-the-loop chat: tools without `execute` are confirmed in the UI with `addToolOutput`, and the server runs them on the next request. One class part component, registered under the `tool` fallback key, renders every tool.

Port of [`ai-e2e-next/app/chat/human-in-the-loop`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/human-in-the-loop). Guide: [Chatbot Tool Usage](/guide/chatbot-tool-usage#human-in-the-loop-with-client-side-tools).

<EmberDemo name="human-in-the-loop" height="340px" />

**Try it:** Ask "What is the weather in Berlin?" and answer Yes or No; or "What is the local time in Tokyo?" (no confirmation).

## Component

<<< ../../examples/ember/app/examples/human-in-the-loop.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/human-in-the-loop/route.ts

<<< ../../examples/ember/server/routes/human-in-the-loop/tools.ts

<<< ../../examples/ember/server/routes/human-in-the-loop/utils.ts
