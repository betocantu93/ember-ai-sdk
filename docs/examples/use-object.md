# useObject

The Nuxt `useObject` page: generates five notifications with loading, Stop, Clear and error states.

Port of [`nuxt-openai/pages/use-object`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-object). Guide: [Object Generation](/guide/object-generation).

<EmberDemo name="use-object" height="360px" />

**Try it:** Click "Generate notifications", then Stop or Clear.

## Component

<<< ../../examples/ember/app/examples/use-object.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/use-object.ts

<<< ../../examples/ember/server/schemas/notification-schema.ts
