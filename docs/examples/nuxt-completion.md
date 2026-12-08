# Completion (Nuxt)

The Nuxt completion page: a form bound to `completion.input` with `handleInputChange`, submitted with `handleSubmit`; the completion streams in above the form.

Port of [`nuxt-openai/pages/completion`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/completion). Guide: [Completion](/guide/completion).

<EmberDemo name="nuxt-completion" height="220px" />

**Try it:** Click a suggestion, or type your own.

## Component

<<< ../../examples/ember/app/examples/nuxt-completion.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/nuxt-completion.ts
