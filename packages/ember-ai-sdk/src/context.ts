import { tracked } from '@glimmer/tracking';

export class CompletionStore {
  /** Whether an instance already set the initial completion (later instances with the id keep the value). */
  initialized = false;
  @tracked completion = '';
  @tracked loading = false;
  @tracked error: Error | undefined = undefined;
}

export class StructuredObjectStore<RESULT = unknown> {
  /** Whether an instance already set the initial value (later instances with the id keep the value). */
  initialized = false;
  @tracked object: RESULT | undefined = undefined;
  @tracked loading = false;
  @tracked error: Error | undefined = undefined;
}

class KeyedStore<T> {
  #items = new Map<string, T>();
  #create: () => T;

  constructor(create: () => T) {
    this.#create = create;
  }

  get(key: string): T {
    let item = this.#items.get(key);
    if (item === undefined) {
      item = this.#create();
      this.#items.set(key, item);
    }
    return item;
  }
}

/**
 * Shared state for `Completion` and `StructuredObject` instances with the same `id`
 * (the Svelte adapter's `createAIContext`, React's SWR cache). `useCompletion(this, ...)` and
 * `useObject(this, ...)` use one context per owner (the app instance); pass a context as
 * `options.context` to share state between instances created with `new`.
 */
export class AIContext {
  readonly completions = new KeyedStore(() => new CompletionStore());
  readonly objects = new KeyedStore(() => new StructuredObjectStore());
}

export function createAIContext(): AIContext {
  return new AIContext();
}

const contexts = new WeakMap<object, AIContext>();

/** The context shared by everything created against `owner`. */
export function contextFor(owner: object): AIContext {
  let context = contexts.get(owner);
  if (context === undefined) {
    context = new AIContext();
    contexts.set(owner, context);
  }
  return context;
}
