# Structured object

The SvelteKit structured object example: `useObject` streams three notifications for a theme you enter, rendered as the JSON is parsed. The schema is shared by the client and the server.

Port of [`sveltekit-openai/src/routes/structured-object`](https://github.com/vercel/ai/tree/main/examples/sveltekit-openai/src/routes/structured-object). Guide: [Object Generation](/guide/object-generation).

<EmberDemo name="structured-object" height="320px" />

**Try it:** Enter a theme such as "finals week" and send.

## Component

<<< ../../examples/ember/app/examples/structured-object.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/structured-object.ts

<<< ../../examples/ember/server/schemas/structured-object-schema.ts
