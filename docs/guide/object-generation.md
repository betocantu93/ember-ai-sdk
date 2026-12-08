# Object Generation

`StructuredObject` (and `useObject`, which creates one tied to a component) builds interfaces for a
structured JSON object that is being streamed. `experimental_useObject` and
`Experimental_StructuredObject` are deprecated aliases, as in the other adapters.

This guide shows how to generate UIs for structured data on the fly.

## Example

A small demo that generates fake notifications in real time.

<EmberDemo name="use-object" height="320px" />

### Schema

Put the schema in its own file, imported by the client and the server:

```ts
// app/schemas/notification.ts
import { z } from 'zod';

// define a schema for the notifications
export const notificationSchema = z.object({
  notifications: z.array(
    z.object({
      name: z.string().describe('Name of a fictional person.'),
      message: z.string().describe('Message. Do not use emojis or links.'),
    }),
  ),
});
```

### Client

The client uses `useObject` to stream the object. The results are partial and rendered as they arrive.
Every level of `object` can be `undefined` while it streams; templates handle that for you, since a path
through `undefined` renders nothing:

```gts
// app/components/notifications.gts
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import { useObject } from 'ember-ai-sdk';
import { notificationSchema } from '../schemas/notification';

export default class Notifications extends Component {
  notifications = useObject(this, {
    api: '/api/notifications',
    schema: notificationSchema,
  });

  <template>
    <button type="button" {{on "click" (fn this.notifications.submit "Messages during finals week.")}}>
      Generate notifications
    </button>

    {{#each this.notifications.object.notifications as |notification|}}
      <div>
        <p>{{notification.name}}</p>
        <p>{{notification.message}}</p>
      </div>
    {{/each}}
  </template>
}
```

`submit(input)` sends `input` as the JSON body. Type it with the third type parameter:
`useObject<typeof schema, Notifications, { topic: string }>(this, ...)`.

### Server

On the server, use [`streamText`](https://ai-sdk.dev/docs/reference/ai-sdk-core/stream-text) with
`Output.object()` and return a text stream:

```ts
// POST /api/notifications
import { createTextStreamResponse, Output, streamText, toTextStream } from 'ai';
import { openai } from '@ai-sdk/openai';
import { notificationSchema } from '../schemas/notification';

export async function POST(request: Request) {
  const context = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    output: Output.object({ schema: notificationSchema }),
    prompt: `Generate 3 notifications for a messages app in this context:` + context,
  });

  return createTextStreamResponse({
    stream: toTextStream({ stream: result.stream }),
  });
}
```

## Enum output mode

To classify input into predefined options, use the `enum` output mode. The schema must be an object with
`enum` as its key and a `z.enum` of your options.

### Example: text classification

A classifier that labels statements as true or false.

#### Client

```gts
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import { useObject } from 'ember-ai-sdk';
import { z } from 'zod';

export default class Classify extends Component {
  classification = useObject(this, {
    api: '/api/classify',
    schema: z.object({ enum: z.enum(['true', 'false']) }),
  });

  <template>
    <button
      type="button"
      disabled={{this.classification.loading}}
      {{on "click" (fn this.classification.submit "The earth is flat")}}
    >Classify statement</button>

    {{#if this.classification.object}}
      <div>Classification: {{this.classification.object.enum}}</div>
    {{/if}}
  </template>
}
```

#### Server

Use `streamText` with `Output.choice()`:

```ts
// POST /api/classify
import { createTextStreamResponse, Output, streamText, toTextStream } from 'ai';

export async function POST(request: Request) {
  const context = await request.json();

  const result = streamText({
    model: openai('gpt-4o'),
    output: Output.choice({ options: ['true', 'false'] }),
    prompt: `Classify this statement as true or false: ${context}`,
  });

  return createTextStreamResponse({
    stream: toTextStream({ stream: result.stream }),
  });
}
```

## Customized UI

`StructuredObject` also tracks loading and error state.

### Loading state

`loading` (React's `isLoading`) is true while the object is generated. Use it to show a spinner or disable
the submit button:

```gts
<template>
  {{#if this.notifications.loading}}<Spinner />{{/if}}

  <button
    type="button"
    disabled={{this.notifications.loading}}
    {{on "click" (fn this.notifications.submit "Messages during finals week.")}}
  >Generate notifications</button>

  {{#each this.notifications.object.notifications as |notification|}}
    <div>
      <p>{{notification.name}}</p>
      <p>{{notification.message}}</p>
    </div>
  {{/each}}
</template>
```

### Stop handler

`stop` stops the generation, for example when the user cancels or the server takes too long. The partial
object is kept:

```gts
<template>
  {{#if this.notifications.loading}}
    <button type="button" {{on "click" this.notifications.stop}}>Stop</button>
  {{/if}}
</template>
```

`clear` stops the request and resets `object` and `error`.

### Error state

`error` holds the error thrown during the request. Show a message, or disable the submit button:

::: tip
Show a generic error message such as "Something went wrong." to avoid leaking information from the server.
:::

```gts
<template>
  {{#if this.notifications.error}}<div>An error occurred.</div>{{/if}}
</template>
```

## Event callbacks

`StructuredObject` takes optional callbacks for its lifecycle:

- `onFinish`: called when the generation is complete;
- `onError`: called when the request fails.

```ts
notifications = useObject(this, {
  api: '/api/notifications',
  schema: notificationSchema,
  onFinish({ object, error }) {
    // typed object, undefined if schema validation fails:
    console.log('Object generation completed:', object);
    // error, undefined if schema validation succeeds:
    console.log('Schema validation error:', error);
  },
  onError(error) {
    // error during the fetch request:
    console.error('An error occurred:', error);
  },
});
```

## Configure request options

Configure the endpoint, headers and credentials with `api`, `headers` and `credentials`:

```ts
object = useObject(this, {
  api: '/api/use-object',
  headers: { 'X-Custom-Header': 'CustomValue' },
  credentials: 'include',
  schema: yourSchema,
});
```

## Sharing an object

`useObject(this, { id })` instances with the same `id` share `object`, `loading` and `error` across your
app, like React's `useObject`. `new StructuredObject({ id })` shares only through a context; see
[createAIContext](/api/context).

## Example

The [structured-object example](/examples/structured-object) is the SvelteKit one, ported. Its server
route:

<EmberDemo name="structured-object" height="300px" />

<<< ../../examples/ember/server/routes/structured-object.ts
