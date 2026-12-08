# useChat with attachments

The Nuxt attachments page: images from a file input are sent with `sendMessage({ text, files })` (a `FileList`) and rendered as file parts.

Port of [`nuxt-openai/pages/use-chat-attachments`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-attachments). Guide: [Chatbot: Attachments](/guide/chatbot#attachments).

<EmberDemo name="use-chat-attachments" height="340px" />

**Try it:** Click "Describe these sample images" (it attaches two bundled images), or pick your own.

## Component

<<< ../../examples/ember/app/examples/use-chat-attachments.gts

<<< ../../examples/ember/app/examples/nuxt-shared.ts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/nuxt-chat.ts
