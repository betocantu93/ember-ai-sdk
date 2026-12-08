# Chat with tools

The SvelteKit chat example: a chat with a server-side tool (`getWeatherInformation`), a tool that asks the user for confirmation (`askForConfirmation`) and a client-side tool that runs automatically in `onToolCall` (`getLocation`). Tool parts are rendered inline in the template, by `part.type` and `part.state`.

Port of [`sveltekit-openai/src/routes/chat`](https://github.com/vercel/ai/tree/main/examples/sveltekit-openai/src/routes/chat). Guide: [Chatbot Tool Usage](/guide/chatbot-tool-usage).

<EmberDemo name="chat" height="380px" />

**Try it:** Ask "What is the weather in Berlin?" (server tool, 2 seconds), or "Where am I?" (confirm, then the client tool runs).

## Component

<<< ../../examples/ember/app/examples/chat.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/chat.ts
