# Dynamic tools

The Next.js dynamic tools chat: a static `getWeatherInformation` tool and a dynamic tool, rendered by `tool-getWeatherInformation` and `dynamic-tool` part components, with `step-start` separators.

Port of [`ai-e2e-next/app/chat/dynamic-tools`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/dynamic-tools). Guide: [Chatbot Tool Usage: Dynamic tools](/guide/chatbot-tool-usage#dynamic-tools).

<EmberDemo name="dynamic-tools" height="340px" />

**Try it:** Ask "What is the weather in Berlin?" (it fails the first times, as upstream) or "Where am I?" (a dynamic tool).

## Component

<<< ../../examples/ember/app/examples/dynamic-tools.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/dynamic-tools.ts
