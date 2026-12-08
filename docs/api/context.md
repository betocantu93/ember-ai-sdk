# createAIContext

Shares `Completion` and `StructuredObject` state between instances with the same `id`: the counterpart of
the Svelte adapter's `createAIContext` and of React's SWR cache.

## Import

```ts
import { AIContext, createAIContext } from 'ember-ai-sdk';
// or
import { AIContext, createAIContext } from 'ember-ai-sdk/context';
```

## API signature

```ts
function createAIContext(): AIContext;

class AIContext {
  readonly completions: KeyedStore<CompletionStore>;
  readonly objects: KeyedStore<StructuredObjectStore>;
}
```

### Returns

| Name | Type | Description |
| --- | --- | --- |
| `completions` | `KeyedStore<CompletionStore>` | The completion state by `id`: tracked `completion`, `loading`, `error`. |
| `objects` | `KeyedStore<StructuredObjectStore>` | The object state by `id`: tracked `object`, `loading`, `error`. |

`KeyedStore#get(id)` returns the store for an id, creating it on first use. You don't need to read the
stores yourself: pass the context to `Completion` and `StructuredObject`.

## How state is shared

| Created with | Shares with |
| --- | --- |
| `useCompletion(this, { id })`, `useObject(this, { id })` | every `use*` instance with the same `id` and the same owner (the application instance) |
| `new Completion({ id, context })`, `new StructuredObject({ id, context })` | every instance with the same `id` and the same `context` |
| `new Completion({ id })`, `new StructuredObject({ id })` | nothing: a private store |

`useCompletion` and `useObject` use one context per owner (`getOwner(this)`), created on first use. A
`context` passed in the options takes precedence. Since each test has its own owner, shared state does not
leak between tests.

Shared: `completion`, `loading` and `error` of a completion; `object`, `loading` and `error` of an object.
`Completion#input` is per instance. The first instance created with an `id` sets the initial value
(`initialCompletion`, `initialValue`); later instances read the shared value.

`Chat` has no shared store: to share a chat, share the instance (for example from a service).

## Examples

### Two components, one completion

```ts
// both components show the same completion, loading state and error
class SummaryButton extends Component {
  summary = useCompletion(this, { id: 'summary', api: '/api/summarize' });
}

class SummaryPanel extends Component {
  summary = useCompletion(this, { id: 'summary', api: '/api/summarize' });
}
```

### An explicit context

Outside of an owner, e.g. in plain classes or a library, share through a context:

```ts
import { Completion, createAIContext } from 'ember-ai-sdk';

const context = createAIContext();

const a = new Completion({ id: 'draft', context });
const b = new Completion({ id: 'draft', context });

await a.complete('Write a haiku');
b.completion; // the same haiku
```

A context scoped to part of your UI, as Svelte's `createAIContext()` scopes it to a component tree, is a
context you create in a service or a parent component and pass down.
