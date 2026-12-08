# Resumable streams

The Next.js resumable stream chat (`/resume` and `/resume/:id`). The POST route registers the outgoing stream with `consumeSseStream`; the GET route replays it. The `/resume/:id` page loads the stored messages and calls `chat.resumeStream()` in the constructor, as upstream's page does (`resume: true` does the same). The server uses an in-memory stand-in for `resumable-stream`, so it runs in the browser.

Port of [`ai-e2e-next/app/chat/resume`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/resume). Guide: [Chatbot Resume Streams](/guide/chatbot-resume-streams).

<EmberDemo name="resume" height="400px" />

**Try it:** Send a message, then open another docs page and come back while it streams: the demo mounts again and resumes the stream.

The demo wraps the example component the way the examples app's route does: [`docs/demos/resume.gts`](https://github.com/betocantu93/ember-ai-sdk/blob/main/docs/demos/resume.gts).

## Component

<<< ../../examples/ember/app/examples/resume.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/resume/route.ts

<<< ../../examples/ember/server/routes/resume/stream.ts

<<< ../../examples/ember/server/routes/resume/load.ts
