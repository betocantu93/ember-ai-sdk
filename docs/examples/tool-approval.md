# Tool approval

The Next.js tool approval chat: an agent with a weather tool that needs approval. San Francisco is approved automatically, New York denied by policy, any other city asks you. The `tool-weather` part is rendered by a class component that calls `addToolApprovalResponse` through `@chat`; `sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses` continues after your answer.

Port of [`ai-e2e-next/app/chat/tool-approval`](https://github.com/vercel/ai/tree/main/examples/ai-e2e-next/app/chat/tool-approval). Guide: [Chatbot Tool Usage](/guide/chatbot-tool-usage#tool-execution-approval).

<EmberDemo name="tool-approval" height="360px" />

**Try it:** Click a suggestion: San Francisco is approved automatically, New York denied by policy, other cities ask you.

## Component

<<< ../../examples/ember/app/examples/tool-approval.gts

<<< ../../examples/ember/app/components/tool/weather-with-approval-view.gts

## Server route

The route is the upstream route with the model replaced by a scripted mock model (`model(...)`), so it runs without an API key, in the browser for these docs.

<<< ../../examples/ember/server/routes/tool-approval.ts

<<< ../../examples/ember/server/agent/openai/weather-tool-approval-agent.ts
