---
layout: home
hero:
  name: ember-ai-sdk
  text: The AI SDK UI layer for Ember
  image:
    src: /hero.webp
    alt: The generative UI demo mid-stream, a weather tool card and an itinerary filling in as data parts arrive
  tagline: "Chat, completion and streamed objects with granular tracked state, and typed components for every message part. Built on the AI SDK's framework-agnostic ai package, like @ai-sdk/svelte and @ai-sdk/vue."
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Examples
      link: /examples/
features:
  - title: Same API as useChat
    details: '<code>Chat</code> is <code>AbstractChat</code> from <code>ai</code> with tracked state: sendMessage, regenerate, stop, resumeStream, addToolOutput, tool approvals, data parts, attachments, transports.'
  - title: One token, one text node
    details: 'Streamed chunks are patched into per-key tracked storage. A long conversation does not re-render per token: only the text of the streaming part updates.'
  - title: Generative UI with components
    details: '<code>&lt;MessageParts&gt;</code> renders text, reasoning, files, sources, data parts and each tool with its own component, typed from your UIMessage.'
---

<div class="home-demo">

<EmberDemo name="generative-ui" height="600px" />

<p class="home-demo__caption">A live demo: every answer streams reasoning, tool calls, a data part, sources and an approval, and each part is rendered by its own Ember component. The model is scripted and runs in your browser: no API key needed. <a href="./examples/generative-ui">See the source</a>.</p>

</div>
