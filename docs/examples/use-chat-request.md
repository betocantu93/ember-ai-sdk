# useChat custom request

The Nuxt custom request page: `prepareSendMessagesRequest` sends only the last message; the server would add the history itself.

Port of [`nuxt-openai/pages/use-chat-request`](https://github.com/vercel/ai/tree/main/examples/nuxt-openai/pages/use-chat-request). Guide: [Chatbot: Request configuration](/guide/chatbot#request-configuration).

<EmberDemo name="use-chat-request" height="300px" />

**Try it:** Click both suggestions; the server says it received one message each time.

## Component

<<< ../../examples/ember/app/examples/use-chat-request.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/use-chat-request.ts
