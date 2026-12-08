# Error Handling and Warnings

## Warnings

The AI SDK shows warnings when something might not work as expected, so you can fix problems before they
cause errors.

### When warnings appear

Warnings use `console.warn` in the browser (and `process.emitWarning` in Node.js). They appear for:

- **unsupported features**: a feature or setting the model doesn't support;
- **compatibility warnings**: a feature used in a compatibility mode;
- **deprecations**: a deprecated API, option or message format;
- **other warnings** reported by the model.

All warnings include "AI SDK Warning", for example:

```
AI SDK Warning: The feature "temperature" is not supported by this model
```

### Turning off warnings

Turn off all warnings with a global:

```ts
globalThis.AI_SDK_LOG_WARNINGS = false;
```

Or handle them yourself. The function receives the warnings and the optional provider and model ids:

```ts
globalThis.AI_SDK_LOG_WARNINGS = ({ warnings, provider, model }) => {
  // handle warnings your own way
};
```

Server-side, `streamText` and `generateText` also take a per-call `onWarning`. Deprecation warnings carry
a stable `AISDK_DEP_*` code; see the AI SDK's
[error handling guide](https://ai-sdk.dev/docs/ai-sdk-ui/error-handling) for the list.

## Error handling

### The error property

`Chat`, `Completion` and `StructuredObject` have a tracked `error` property. Use it to show an error
message, disable the submit button, or show a retry button.

::: tip
Show a generic error message such as "Something went wrong." to avoid leaking information from the server.
:::

```gts
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { useChat } from 'ember-ai-sdk';
import type { UIMessage } from 'ai';

const textOf = (message: UIMessage) =>
  message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('');

export default class ChatComponent extends Component {
  @tracked input = '';

  chat = useChat(this);

  updateInput = (event: Event) => (this.input = (event.target as HTMLInputElement).value);

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  retry = () => void this.chat.regenerate();

  <template>
    {{#each this.chat.messages key="id" as |m|}}
      <div>{{m.role}}: {{textOf m}}</div>
    {{/each}}

    {{#if this.chat.error}}
      <div>An error occurred.</div>
      <button type="button" {{on "click" this.retry}}>Retry</button>
    {{/if}}

    <form {{on "submit" this.submit}}>
      <input value={{this.input}} disabled={{if this.chat.error true}} {{on "input" this.updateInput}} />
    </form>
  </template>
}
```

`chat.clearError()` resets the error and the status to `ready` without retrying.

<EmberDemo name="nuxt-chat" height="300px" />

#### Alternative: replace the failed message

Alternatively, replace the failed user message with the new input. If the answer started streaming before
the error, remove both the partial answer and its user message:

```ts
submit = (event: SubmitEvent) => {
  event.preventDefault();

  if (this.chat.error != null) {
    const messages = this.chat.messages;
    this.chat.messages = messages.at(-1)?.role === 'assistant' ? messages.slice(0, -2) : messages.slice(0, -1);
  }

  void this.chat.sendMessage({ text: this.input });
  this.input = '';
};
```

### Error callback

Handle errors in the `onError` callback of `useChat`/`Chat`, `useCompletion`/`Completion` and
`useObject`/`StructuredObject`. It receives the error.

Errors created by the AI SDK are exported error classes with `.isInstance()` guards:

| Error class | AI SDK UI failure |
| --- | --- |
| [`APICallError`](https://ai-sdk.dev/docs/reference/ai-sdk-errors/ai-api-call-error) | A chat transport or completion request returns a non-successful HTTP response. |
| [`EmptyResponseBodyError`](https://ai-sdk.dev/docs/reference/ai-sdk-errors/ai-empty-response-body-error) | A successful chat transport or completion response has no body. |
| [`UIMessageStreamError`](https://ai-sdk.dev/docs/reference/ai-sdk-errors/ai-ui-message-stream-error) | A completion data stream reports an error, or a UI message stream contains invalid chunks. |
| [`InvalidArgumentError`](https://ai-sdk.dev/docs/reference/ai-sdk-errors/ai-invalid-argument-error) | An invalid stream protocol or message id is used. |
| [`UnsupportedFunctionalityError`](https://ai-sdk.dev/docs/reference/ai-sdk-errors/ai-unsupported-functionality-error) | A `FileList` is used in an environment that does not support it. |

Errors thrown by custom fetch implementations, callbacks and stream parsers propagate unchanged.

```ts
import { APICallError, EmptyResponseBodyError } from 'ai';

chat = useChat(this, {
  onError: (error) => {
    if (APICallError.isInstance(error)) {
      console.error('Request failed with status:', error.statusCode);
    } else if (EmptyResponseBodyError.isInstance(error)) {
      console.error('The server returned no response body.');
    } else {
      console.error(error);
    }
  },
});
```

For AI SDK UI requests, `APICallError.requestBodyValues` is `undefined`, so prompts and messages are not
copied into client-side errors. The response text is in `message` and `responseBody`; show users a generic
message.

`StructuredObject` throws plain `Error`s with the response text for non-successful responses (as the
other adapters' `useObject` does); its `onFinish` receives schema validation errors.

### Injecting errors for testing

To test your error UI, throw in the route handler:

```ts
export async function POST(request: Request) {
  throw new Error('This is a test error');
}
```

In component tests, answer with an error response instead; see [Testing](./testing#errors).
