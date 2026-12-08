# useChat attachments (append)

The Nuxt "append" attachments page: the files are converted with `convertFileListToFileUIParts` and sent as message parts.

Port of [`nuxt-openai/pages/use-chat-attachments-append`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-attachments-append). Guide: [Chatbot: Attachments](/guide/chatbot#attachments).

<EmberDemo name="use-chat-attachments-append" height="340px" />

**Try it:** Click "Describe these sample images" (it attaches two bundled images), or pick your own.

## Component

<<< ../../examples/ember/app/examples/use-chat-attachments-append.gts

<<< ../../examples/ember/app/examples/nuxt-shared.ts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/nuxt-chat.ts
