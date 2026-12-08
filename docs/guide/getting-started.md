# Getting started

ember-ai-sdk is the [AI SDK UI](https://ai-sdk.dev/docs/ai-sdk-ui) layer for Ember. It plays the role
`@ai-sdk/react`, `@ai-sdk/vue` and `@ai-sdk/svelte` play for their frameworks: the `ai` package does the
work (the chat state machine, transports, the UI message stream protocol), and ember-ai-sdk gives it
tracked state and an Ember API.

## Install

```sh
pnpm add ember-ai-sdk ai
```

Requirements: `ember-source` 6.8 or newer (it uses `@ember/reactive/collections`), a v2-addon capable build
(Embroider + Vite), and `ai` 7.

## Your first chat

The server side is plain AI SDK: any route that returns `streamText(...).toUIMessageStreamResponse()`.
For example, with your backend of choice:

```ts
// POST /api/chat
import { convertToModelMessages, streamText } from 'ai';
import { openai } from '@ai-sdk/openai';

export async function POST(request: Request) {
  const { messages } = await request.json();
  const result = streamText({
    model: openai('gpt-4o'),
    messages: await convertToModelMessages(messages),
  });
  return result.toUIMessageStreamResponse();
}
```

The client is a component with a `Chat`:

```gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { useChat } from 'ember-ai-sdk';

export default class MyChat extends Component {
  @tracked input = '';

  // a Chat tied to this component: its request stops when the component is destroyed
  chat = useChat(this);

  send = (event: SubmitEvent) => {
    event.preventDefault();
    this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  update = (event: Event) => (this.input = (event.target as HTMLInputElement).value);

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <div>
        {{if (eq message.role "user") "User: " "AI: "}}
        {{#each message.parts as |part|}}
          {{#if (eq part.type "text")}}{{part.text}}{{/if}}
        {{/each}}
      </div>
    {{/each}}

    <form {{on "submit" this.send}}>
      <input value={{this.input}} {{on "input" this.update}} disabled={{eq this.chat.status "streaming"}} />
      <button type="submit">Send</button>
    </form>
  </template>
}
```

`chat.messages`, `chat.status` and `chat.error` are tracked. As the answer streams in, only the text of the
part being written re-renders; see [Rendering performance](./performance).

`new Chat(...)` works too (the Svelte and Angular API); `useChat(this, init)` creates one and ties its
lifetime to `this`.

## Try it

This is the sveltekit example's chat, ported, with server and client tools:

<EmberDemo name="chat" height="380px" />

## Next

- [Chatbot](./chatbot): the full `Chat` API.
- [Generative User Interfaces](./generative-user-interfaces): render tool calls and data parts with components.
- [Examples](/examples/): every upstream UI example, ported and live.
