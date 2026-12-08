import {
  generateId,
  isAbortError,
  normalizeHeaders,
  safeValidateTypes,
  type FetchFunction,
} from '@ai-sdk/provider-utils';
import {
  asSchema,
  isDeepEqualData,
  parsePartialJson,
  type DeepPartial,
  type FlexibleSchema,
  type InferSchema,
} from 'ai';
import {
  createAIContext,
  type AIContext,
  type StructuredObjectStore,
} from './context.ts';

export type StructuredObjectOptions<
  SCHEMA extends FlexibleSchema,
  RESULT = InferSchema<SCHEMA>,
> = {
  /**
   * The API endpoint. It should stream JSON that matches the schema as chunked text.
   */
  api: string;

  /**
   * A schema that defines the shape of the complete object.
   */
  schema: SCHEMA;

  /**
   * An unique identifier. If not provided, a random one will be
   * generated. When provided, instances with the same `id` (and context)
   * have shared state.
   */
  id?: string;

  /**
   * An optional value for the initial object.
   */
  initialValue?: DeepPartial<RESULT>;

  /**
   * Custom fetch implementation. You can use it as a middleware to intercept requests,
   * or to provide a custom fetch implementation for e.g. testing.
   */
  fetch?: FetchFunction;

  /**
   * Callback that is called when the stream has finished.
   */
  onFinish?: (event: {
    /**
     * The generated object (typed according to the schema).
     * Can be undefined if the final object does not match the schema.
     */
    object: RESULT | undefined;

    /**
     * Optional error object. This is e.g. a TypeValidationError when the final object does not match the schema.
     */
    error: Error | undefined;
  }) => Promise<void> | void;

  /**
   * Callback function to be called when an error is encountered.
   */
  onError?: (error: Error) => void;

  /**
   * Additional HTTP headers to be included in the request.
   */
  headers?: Record<string, string> | Headers;

  /**
   * The credentials mode to be used for the fetch request.
   * Possible values are: 'omit', 'same-origin', 'include'.
   * Defaults to 'same-origin'.
   */
  credentials?: RequestCredentials;

  /** Share state with other instances that have the same `id` (see `createAIContext`). */
  context?: AIContext;
};

/**
 * Streams a JSON object that matches a schema: the Ember counterpart of `useObject` /
 * Svelte's `StructuredObject`.
 */
export class StructuredObject<
  SCHEMA extends FlexibleSchema,
  RESULT = InferSchema<SCHEMA>,
  INPUT = unknown,
> {
  readonly #options: StructuredObjectOptions<SCHEMA, RESULT>;
  readonly #id: string;
  readonly #store: StructuredObjectStore<DeepPartial<RESULT>>;
  #abortController: AbortController | undefined;

  /**
   * The current value for the generated object. Updated as the API streams JSON chunks.
   */
  get object(): DeepPartial<RESULT> | undefined {
    return this.#store.object;
  }

  /** The error object of the API request */
  get error(): Error | undefined {
    return this.#store.error;
  }

  /**
   * Flag that indicates whether an API request is in progress.
   */
  get loading(): boolean {
    return this.#store.loading;
  }

  /** The id of this object. Instances with the same id and context share state. */
  get id(): string {
    return this.#id;
  }

  constructor(options: StructuredObjectOptions<SCHEMA, RESULT>) {
    this.#options = options;
    this.#id = options.id ?? generateId();
    this.#store = (options.context ?? createAIContext()).objects.get(
      this.#id,
    ) as StructuredObjectStore<DeepPartial<RESULT>>;
    if (!this.#store.initialized) {
      this.#store.initialized = true;
      this.#store.object = options.initialValue;
    }
  }

  /**
   * Abort the current request immediately, keep the current partial object if any.
   */
  stop = () => {
    try {
      this.#abortController?.abort();
    } catch {
      // ignore
    } finally {
      this.#store.loading = false;
      this.#abortController = undefined;
    }
  };

  /**
   * Calls the API with the provided input as JSON body.
   */
  submit = async (input: INPUT) => {
    // the controller exists before anything else, so a stop() triggered by any state change
    // below (or right after this call) aborts this submission (as in @ai-sdk/vue)
    const currentAbortController = new AbortController();
    this.#abortController = currentAbortController;

    try {
      this.#clearObject();
      await Promise.resolve();

      if (currentAbortController.signal.aborted) {
        return;
      }

      this.#store.loading = true;

      if (currentAbortController.signal.aborted) {
        if (this.#abortController === undefined) {
          this.#store.loading = false;
        }
        return;
      }

      const actualFetch = this.#options.fetch ?? fetch;
      const response = await actualFetch(this.#options.api, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...normalizeHeaders(this.#options.headers),
        },
        credentials: this.#options.credentials,
        signal: currentAbortController.signal,
        body: JSON.stringify(input),
      });

      if (!response.ok) {
        throw new Error(
          (await response.text()) || 'Failed to fetch the response.',
        );
      }

      if (response.body == null) {
        throw new Error('The response body is empty.');
      }

      let accumulatedText = '';
      let latestObject: DeepPartial<RESULT> | undefined;

      await response.body.pipeThrough(new TextDecoderStream()).pipeTo(
        new WritableStream<string>({
          write: async (chunk) => {
            if (currentAbortController.signal.aborted) {
              throw new DOMException('Stream aborted', 'AbortError');
            }
            accumulatedText += chunk;

            const { value } = await parsePartialJson(accumulatedText);
            const currentObject = value as DeepPartial<RESULT>;

            if (!isDeepEqualData(latestObject, currentObject)) {
              latestObject = currentObject;

              this.#store.object = currentObject;
            }
          },

          close: async () => {
            // an older stream closing must not clear a newer submission's state
            if (this.#abortController === currentAbortController) {
              this.#abortController = undefined;
              this.#store.loading = false;
            }

            if (this.#options.onFinish != null) {
              const validationResult = await safeValidateTypes({
                value: latestObject,
                schema: asSchema(this.#options.schema),
              });

              await this.#options.onFinish(
                validationResult.success
                  ? {
                      object: validationResult.value as RESULT,
                      error: undefined,
                    }
                  : { object: undefined, error: validationResult.error },
              );
            }
          },
        }),
      );
    } catch (error) {
      if (isAbortError(error)) {
        return;
      }

      const coalescedError =
        error instanceof Error ? error : new Error(String(error));
      if (this.#options.onError) {
        this.#options.onError(coalescedError);
      }

      this.#store.loading = false;
      this.#store.error = coalescedError;
    }
  };

  /**
   * Clears the object state.
   */
  clear = () => {
    this.stop();
    this.#clearObject();
  };

  #clearObject = () => {
    this.#store.object = undefined;
    this.#store.error = undefined;
    this.#store.loading = false;
  };
}
