# StructuredObject / useObject

Consumes a text stream that represents a JSON object and parses it into a (partial) object typed by a
schema. Use it with `streamText` and `Output.object()` on the server. The Ember counterpart of `useObject`
and Svelte's `StructuredObject`.

## Import

```ts
import { StructuredObject, useObject } from 'ember-ai-sdk';
// or
import { StructuredObject } from 'ember-ai-sdk/structured-object';
import { useObject } from 'ember-ai-sdk/use';
```

`experimental_useObject`, `Experimental_StructuredObject` and `Experimental_StructuredObjectOptions` are
deprecated aliases.

## API signature

```ts
class StructuredObject<SCHEMA extends FlexibleSchema, RESULT = InferSchema<SCHEMA>, INPUT = unknown> {
  constructor(options: StructuredObjectOptions<SCHEMA, RESULT>);
}

function useObject<SCHEMA extends FlexibleSchema, RESULT = InferSchema<SCHEMA>, INPUT = unknown>(
  parent: object,
  options: StructuredObjectOptions<SCHEMA, RESULT>,
): StructuredObject<SCHEMA, RESULT, INPUT>;
```

`useObject(parent, options)` creates a `StructuredObject` that shares state by `id` with the other
`useObject` instances of the same owner (the application), and calls `stop()` when `parent` is destroyed.
A context passed in `options.context` takes precedence.

### Type parameters

| Name | Description |
| --- | --- |
| `SCHEMA` | The schema (Zod, Standard Schema or JSON schema). |
| `RESULT` | The type of the complete object. Inferred from the schema. |
| `INPUT` | The type of the value passed to `submit`. Defaults to `unknown`. |

### Parameters (`StructuredObjectOptions`)

| Name | Type | Description |
| --- | --- | --- |
| `api` | `string` | The endpoint. It should stream JSON that matches the schema as text. |
| `schema` | `FlexibleSchema` (Zod schema, JSON schema) | The shape of the complete object. Used to type `object` and to validate the final object for `onFinish`. |
| `id` | `string` | A unique identifier. Instances with the same `id` and context share `object`, `loading` and `error`. Defaults to a random id. |
| `initialValue` | `DeepPartial<RESULT>` | The initial object. Only the first instance with an `id` sets it. |
| `fetch` | `FetchFunction` | Custom fetch, e.g. a middleware or a test double. |
| `headers` | `Record<string, string> \| Headers` | Additional HTTP headers. |
| `credentials` | `RequestCredentials` | The fetch credentials mode. Defaults to `'same-origin'`. |
| `onError` | `(error: Error) => void` | Called when the request fails. |
| `onFinish` | `(result: { object: RESULT \| undefined; error: Error \| undefined }) => Promise<void> \| void` | Called when the stream has finished. `object` is the typed final object, or `undefined` if it does not match the schema; `error` is then the validation error (e.g. a `TypeValidationError`). |
| `context` | `AIContext` | Share state with other instances that have the same `id` (see [createAIContext](./context)). |

## Properties

| Name | Type | Description |
| --- | --- | --- |
| `id` | `string` | The id of this object. |
| `object` | `DeepPartial<RESULT> \| undefined` | Tracked. The current object, updated as the JSON streams in. |
| `loading` | `boolean` | Tracked. Whether a request is in progress (React's `isLoading`). |
| `error` | `Error \| undefined` | Tracked. The error of the request, if any. |

## Methods

All methods are arrow functions on the instance, so they can be passed to `on` and `fn` unbound.

| Name | Type | Description |
| --- | --- | --- |
| `submit` | `(input: INPUT) => Promise<void>` | Clears the object and calls the API with `input` as the JSON body. |
| `stop` | `() => void` | Aborts the current request and keeps the current partial object. |
| `clear` | `() => void` | Stops the request and clears `object` and `error`. |

## Example

```gts
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import { useObject } from 'ember-ai-sdk';
import { z } from 'zod';

const schema = z.object({
  notifications: z.array(z.object({ name: z.string(), message: z.string() })),
});

export default class Notifications extends Component {
  object = useObject(this, { api: '/api/notifications', schema });

  <template>
    <button type="button" disabled={{this.object.loading}} {{on "click" (fn this.object.submit "Finals week")}}>
      Generate
    </button>
    {{#each this.object.object.notifications as |notification|}}
      <p>{{notification.name}}: {{notification.message}}</p>
    {{/each}}
  </template>
}
```

## Learn more

- [Object Generation](/guide/object-generation)
- [useObject example](/examples/use-object)
