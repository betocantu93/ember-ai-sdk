import { normalizeHeaders } from '@ai-sdk/provider-utils';
import { tracked } from '@glimmer/tracking';
import {
  callCompletionApi,
  generateId,
  type CompletionRequestOptions,
  type UseCompletionOptions,
} from 'ai';
import {
  createAIContext,
  type AIContext,
  type CompletionStore,
} from './context.ts';

export type CompletionOptions<BODY extends object = object> = Readonly<
  UseCompletionOptions<BODY> & {
    /** Share state with other instances that have the same `id` (see `createAIContext`). */
    context?: AIContext;
  }
>;

/**
 * Text completion with tracked state: the Ember counterpart of `useCompletion` / Svelte's
 * `Completion`.
 */
export class Completion<BODY extends object = object> {
  readonly #options: CompletionOptions<BODY>;
  readonly #api: string;
  readonly #id: string;
  readonly #streamProtocol: 'data' | 'text';
  readonly #store: CompletionStore;
  #abortController: AbortController | undefined;

  /** The current value of the input. Writable, so it can be bound to form inputs. */
  @tracked input: string;

  constructor(options: CompletionOptions<NoInfer<BODY>> = {}) {
    this.#options = options;
    this.#api = options.api ?? '/api/completion';
    this.#id = options.id ?? generateId();
    this.#streamProtocol = options.streamProtocol ?? 'data';
    this.#store = (options.context ?? createAIContext()).completions.get(
      this.#id,
    );
    // like React (SWR) and Vue: the first instance with an id sets the initial completion,
    // later ones read the shared value (writing it here would also update state during render)
    if (!this.#store.initialized) {
      this.#store.initialized = true;
      this.#store.completion = options.initialCompletion ?? '';
    }
    this.input = options.initialInput ?? '';
  }

  /** The id of this completion. Instances with the same id and context share state. */
  get id(): string {
    return this.#id;
  }

  /** The current completion result */
  get completion(): string {
    return this.#store.completion;
  }
  set completion(value: string) {
    this.#store.completion = value;
  }

  /** Update the completion state (`setCompletion` of React's and Vue's `useCompletion`). */
  setCompletion = (completion: string) => {
    this.completion = completion;
  };

  /** The error object of the API request */
  get error(): Error | undefined {
    return this.#store.error;
  }

  /** Flag that indicates whether an API request is in progress. */
  get loading(): boolean {
    return this.#store.loading;
  }

  /** Abort the current request immediately, keep the generated tokens if any. */
  stop = () => {
    try {
      this.#abortController?.abort();
    } catch {
      // ignore
    } finally {
      this.#store.loading = false;
    }
  };

  /** Send a new prompt to the API endpoint and update the completion state. */
  complete = async (prompt: string, options?: CompletionRequestOptions<BODY>) =>
    this.#triggerRequest(prompt, options);

  /** Form submission handler to automatically reset input and call the completion API */
  handleSubmit = async (event?: { preventDefault?: () => void }) => {
    event?.preventDefault?.();
    if (this.input) {
      await this.complete(this.input);
    }
  };

  /** Update the input from an `input` event: `{{on "input" this.completion.handleInputChange}}`. */
  handleInputChange = (event: Event) => {
    this.input = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  };

  #triggerRequest = async (
    prompt: string,
    options?: CompletionRequestOptions<BODY>,
  ) => {
    return callCompletionApi({
      api: this.#api,
      prompt,
      credentials: this.#options.credentials,
      headers: {
        ...normalizeHeaders(this.#options.headers),
        ...normalizeHeaders(options?.headers),
      },
      body: {
        ...this.#options.body,
        ...options?.body,
      },
      streamProtocol: this.#streamProtocol,
      fetch: this.#options.fetch,
      setCompletion: (completion) => {
        this.completion = completion;
      },
      setLoading: (loading) => {
        this.#store.loading = loading;
      },
      setError: (error) => {
        this.#store.error = error;
      },
      setAbortController: (abortController) => {
        this.#abortController = abortController ?? undefined;
      },
      getAbortController: () => this.#abortController ?? null,
      onFinish: this.#options.onFinish,
      onError: this.#options.onError,
    });
  };
}
