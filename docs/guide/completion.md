# Completion

`Completion` (and `useCompletion`, which creates one tied to a component) builds a user interface for text
completions. It streams completions from your AI provider, manages the prompt input, and updates the UI as
the completion arrives.

This guide shows how to generate text completions and stream them to your users.

## Example

```gts
// app/components/completion.gts
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { useCompletion } from 'ember-ai-sdk';

export default class CompletionForm extends Component {
  completion = useCompletion(this, { api: '/api/completion' });

  <template>
    <form {{on "submit" this.completion.handleSubmit}}>
      <input
        name="prompt"
        id="input"
        value={{this.completion.input}}
        {{on "input" this.completion.handleInputChange}}
      />
      <button type="submit">Submit</button>
      <div>{{this.completion.completion}}</div>
    </form>
  </template>
}
```

```ts
// POST /api/completion
import { createUIMessageStreamResponse, streamText, toUIMessageStream } from 'ai';
import { openai } from '@ai-sdk/openai';

export async function POST(request: Request) {
  const { prompt }: { prompt: string } = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    prompt,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}
```

`handleSubmit` sends the input to your endpoint when the form is submitted, and the completion streams back
into the tracked `completion` property. The user sees the response as soon as it is available.

`input` is a tracked property of the `Completion`; `handleInputChange` updates it from an `input` event,
since Ember has no two-way binding.

<EmberDemo name="nuxt-completion" height="220px" />

## Customized UI

`Completion` also lets you manage the prompt from code, show loading and error states, and complete
without user interaction.

### Loading and error states

`loading` is true while the request runs:

```gts
<template>
  {{#if this.completion.loading}}<Spinner />{{/if}}
</template>
```

`error` holds the error thrown during the request. Show it, or report it from the `onError` callback (a
toast, for example):

```ts
completion = useCompletion(this, {
  onError: (error) => this.toasts.error(error.message),
});
```

```gts
<template>
  {{#if this.completion.error}}<div>{{this.completion.error.message}}</div>{{/if}}
</template>
```

### Controlled input

`handleSubmit` and `handleInputChange` cover the common case. For form validation or custom components,
set `input` yourself (React's `setInput`) and call `complete`:

```gts
<template>
  <MyCustomInput @value={{this.completion.input}} @onChange={{this.setInput}} />
</template>
```

```ts
setInput = (value: string) => {
  this.completion.input = value;
};

// or skip the input entirely:
summarize = () => this.completion.complete(this.args.article.text);
```

`completion` is writable too: `this.completion.completion = ''`, or `setCompletion('')` as in React.

### Cancelation

To abort the response while it is still streaming, call `stop`. The fetch request is aborted, which saves
resources:

```gts
<template>
  <button type="button" disabled={{not this.completion.loading}} {{on "click" this.completion.stop}}>
    Stop
  </button>
</template>
```

### Throttling UI updates

React's `useCompletion` takes a `throttle` option. `Completion` doesn't: its state is one tracked string,
and a token re-renders only the places that read `completion`. If that is expensive (Markdown), derive a
throttled value in your component.

## Autocomplete

The [completion example](/examples/completion) (a port of the SvelteKit one) uses `Completion` for inline
suggestions: it completes after each keystroke (debounced), and Tab accepts the suggestion:

<EmberDemo name="completion" height="200px" />

<<< ../../examples/ember/app/examples/completion.gts

## Event callbacks

`Completion` takes optional callbacks for the stages of the lifecycle, for logging, analytics or other
state updates:

```ts
completion = useCompletion(this, {
  onFinish: (prompt: string, completion: string) => {
    console.log('Finished streaming completion:', completion);
  },
  onError: (error: Error) => {
    console.error('An error occurred:', error);
  },
});
```

## Configure request options

By default, `Completion` sends a POST request to `/api/completion` with the prompt in the body. Customize
the request with options:

```ts
completion = useCompletion(this, {
  api: '/api/custom-completion',
  headers: { Authorization: 'your_token' },
  body: { user_id: '123' },
  credentials: 'same-origin',
});
```

The request goes to `/api/custom-completion` with these headers, body fields and credentials.

You can type the additional body fields. The type applies to the body of the options and to the body
passed to `complete`:

```ts
type CompletionBody = { model: 'fast' | 'smart' };

completion = useCompletion<CompletionBody>(this, {
  body: { model: 'fast' },
});

await this.completion.complete('What is a completion?', {
  body: { model: 'smart' },
});
```

## Sharing a completion

`useCompletion(this, { id })` instances with the same `id` share their state (completion, loading, error)
across your app, like React's `useCompletion`, which shares through SWR. Two components can show the same
completion:

```ts
// in a toolbar
completion = useCompletion(this, { id: 'summary' });

// in a sidebar: the same completion, loading and error
completion = useCompletion(this, { id: 'summary' });
```

`new Completion({ id })` without a context does not share. See [createAIContext](/api/context).
