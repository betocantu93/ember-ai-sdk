# Data UI parts

The Next.js data parts chat: the weather tool writes a `data-weather` part (`loading`, then `success`, same id) while it runs. A part component typed with `PartSignature<MyMessage, 'data-weather'>` renders it; `dataPartSchemas` validates it.

Port of [`ai-e2e-next/app/chat/data-ui-parts`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/data-ui-parts). Guide: [Streaming Custom Data](/guide/streaming-data).

<EmberDemo name="data-ui-parts" height="320px" />

**Try it:** Ask "What is the weather in Berlin?".

## Component

<<< ../../examples/ember/app/examples/data-ui-parts.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/data-ui-parts.ts
