# Completion

The SvelteKit completion example: inline autocomplete. Every keystroke (debounced) calls `handleSubmit`, the suggestion streams in after the text, and Tab accepts it.

Port of [`sveltekit-openai/src/routes/completion`](https://github.com/vercel/ai/tree/main/examples/sveltekit-openai/src/routes/completion). Guide: [Completion](/guide/completion).

<EmberDemo name="completion" height="200px" />

**Try it:** Click a suggestion, or start typing; press Tab to accept the completion.

## Component

<<< ../../examples/ember/app/examples/completion.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/completion.ts
