# Completion / useCompletion

Text completion with tracked state: streams a completion from your AI provider, manages the prompt input,
and updates the UI as the completion arrives. The Ember counterpart of `useCompletion` and Svelte's
`Completion`.

## Import

```ts
import { Completion, useCompletion } from 'ember-ai-sdk';
// or
import { Completion } from 'ember-ai-sdk/completion';
import { useCompletion } from 'ember-ai-sdk/use';
```

## API signature

```ts
class Completion<BODY extends object = object> {
  constructor(options?: CompletionOptions<BODY>);
}

function useCompletion<BODY extends object = object>(
  parent: object,
  options?: CompletionOptions<BODY>,
): Completion<BODY>;
```

`useCompletion(parent, options)` creates a `Completion` that shares state by `id` with the other
`useCompletion` instances of the same owner (the application), and calls `stop()` when `parent` is
destroyed. A context passed in `options.context` takes precedence.

### Type parameters

| Name | Type | Description |
| --- | --- | --- |
| `BODY` | `object` | The type of the additional body fields. Applies to `options.body` and to the `body` passed to `complete`. Not inferred from `options.body` (it is `NoInfer`): pass it explicitly, `useCompletion<MyBody>(this, ...)`. |

### Parameters (`CompletionOptions`)

| Name | Type | Description |
| --- | --- | --- |
| `api` | `string` | The endpoint. Defaults to `'/api/completion'`. |
| `id` | `string` | A unique identifier. Instances with the same `id` and context share `completion`, `loading` and `error`. Defaults to a random id. |
| `initialInput` | `string` | The initial prompt input. |
| `initialCompletion` | `string` | The initial completion. Only the first instance with an `id` sets it; later ones read the shared value. |
| `onFinish` | `(prompt: string, completion: string) => void` | Called when the completion has finished streaming. |
| `onError` | `(error: Error) => void` | Called when the request fails. |
| `headers` | `Record<string, string> \| Headers` | Additional HTTP headers. |
| `body` | `BODY` | Additional body fields. |
| `credentials` | `'omit' \| 'same-origin' \| 'include'` | The fetch credentials mode. Defaults to `'same-origin'`. |
| `streamProtocol` | `'text' \| 'data'` | The stream protocol of the response. Defaults to `'data'` (the UI message stream). |
| `fetch` | `FetchFunction` | Custom fetch, e.g. a middleware or a test double. |
| `context` | `AIContext` | Share state with other instances that have the same `id` (see [createAIContext](./context)). |

React's `throttle` option does not exist; see [Differences](/guide/differences#throttling-is-optional).

## Properties

| Name | Type | Description |
| --- | --- | --- |
| `id` | `string` | The id of this completion. |
| `completion` | `string` | Tracked. The current completion. Writable. |
| `input` | `string` | Tracked. The current value of the input. Writable (React's `setInput`). Not shared between instances. |
| `loading` | `boolean` | Tracked. Whether a request is in progress (React's `isLoading`). |
| `error` | `Error \| undefined` | Tracked. The error of the request, if any. |

## Methods

All methods are arrow functions on the instance, so they can be passed to `on` unbound.

| Name | Type | Description |
| --- | --- | --- |
| `complete` | `(prompt: string, options?: { headers?: Record<string, string> \| Headers; body?: BODY }) => Promise<string \| null \| undefined>` | Sends a prompt and streams the completion into `completion`. Resolves with the completion. |
| `handleSubmit` | `(event?: { preventDefault?: () => void }) => Promise<void>` | Form submit handler: prevents the default and completes `input` (if not empty). |
| `handleInputChange` | `(event: Event) => void` | `input` event handler: sets `input` to the event target's value. |
| `setCompletion` | `(completion: string) => void` | Sets `completion`. |
| `stop` | `() => void` | Aborts the current request and keeps the generated text. |

## Example

```gts
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { useCompletion } from 'ember-ai-sdk';

export default class Autocomplete extends Component {
  completion = useCompletion(this, { api: '/api/completion' });

  <template>
    <form {{on "submit" this.completion.handleSubmit}}>
      <input value={{this.completion.input}} {{on "input" this.completion.handleInputChange}} />
      <button type="submit" disabled={{this.completion.loading}}>Complete</button>
      {{#if this.completion.loading}}
        <button type="button" {{on "click" this.completion.stop}}>Stop</button>
      {{/if}}
    </form>
    <p>{{this.completion.completion}}</p>
  </template>
}
```

## Learn more

- [Completion](/guide/completion)
- [Completion example](/examples/completion)
