# ember-ai-sdk

The [AI SDK UI](https://ai-sdk.dev/docs/ai-sdk-ui) layer for Ember: `Chat` (useChat), `Completion`
(useCompletion) and `StructuredObject` (useObject) with granular tracked state, plus `<MessageParts>` to
render message parts with typed components (generative UI).

It is built on the framework-agnostic [`ai`](https://www.npmjs.com/package/ai) package, the same way
`@ai-sdk/svelte`, `@ai-sdk/vue` and `@ai-sdk/angular` are.

**Docs and live examples:** https://betocantu93.github.io/ember-ai-sdk/

## Install

```sh
pnpm add ember-ai-sdk ai
```

Requires `ember-source` >= 6.8 and an Embroider/Vite (v2 addon) build.

## Usage

```gts
import Component from "@glimmer/component";
import { tracked } from "@glimmer/tracking";
import { useChat, MessageParts } from "ember-ai-sdk";

export default class MyChat extends Component {
  @tracked input = "";
  chat = useChat(this); // POSTs to /api/chat; stops when the component is destroyed

  update = (event: Event) =>
    (this.input = (event.target as HTMLInputElement).value);

  send = (event: SubmitEvent) => {
    event.preventDefault();
    this.chat.sendMessage({ text: this.input });
    this.input = "";
  };

  <template>
    {{#each this.chat.messages key="id" as |message|}}
      <MessageParts @message={{message}} @chat={{this.chat}} />
    {{/each}}
    <form {{on "submit" this.send}}>
      <input value={{this.input}} {{on "input" this.update}} />
    </form>
  </template>
}
```

- `chat.messages`, `chat.status`, `chat.error` are tracked; a streamed token re-renders only the text of
  the part it belongs to.
- `sendMessage`, `regenerate`, `stop`, `resumeStream`, `addToolOutput`, `addToolApprovalResponse`,
  `clearError` come from `AbstractChat` unchanged.
- `<MessageParts @components={{parts}}>` renders each part type (`text`, `reasoning`, `tool-<name>`,
  `data-<name>`, `file`, `source-url`, ...) with your component; `PartSignature<MyMessage, 'tool-getWeather'>`
  types `@part`.

## License

Apache-2.0. Ports code, tests and examples from [vercel/ai](https://github.com/vercel/ai) (Apache-2.0).
