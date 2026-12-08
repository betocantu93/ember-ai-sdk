// Type-level ports (checked by `ember-tsc`, no runtime assertions) of
//   @ai-sdk/svelte src/completion.svelte.test-d.ts
//   @ai-sdk/vue    src/use-completion.test-d.ts
// (vercel/ai f6c4ee45). `expect-type` is not installed, so `expectTypeOf(x).parameter(1).toEqualTypeOf<T>()`
// is `assertType<Equal<Parameters<typeof x>[1], T>>()`. Everything is wrapped in functions that are
// never called: the test bundle imports this file, and calling `complete` would send requests.
import type { CompletionRequestOptions } from 'ai';
import { Completion, useCompletion } from '#src/index.ts';
import {
  assertType,
  type Equal,
} from '../helpers/completion-object-helpers.ts';

type TestBody = {
  model: 'fast' | 'smart';
};

// completion.svelte.test-d.ts
export function completionSvelteTypes() {
  const typedCompletion = new Completion<TestBody>({
    body: { model: 'fast' },
  });

  assertType<
    Equal<
      Parameters<typeof typedCompletion.complete>[1],
      CompletionRequestOptions<TestBody> | undefined
    >
  >();

  void typedCompletion.complete('prompt', { body: { model: 'smart' } });
  void typedCompletion.complete('prompt', {
    body: {
      // @ts-expect-error - model must match TestBody
      model: 'slow',
    },
  });

  const untypedCompletion = new Completion({
    body: { sessionId: 'session-id' },
  });

  void untypedCompletion.complete('prompt', { body: { model: 'fast' } });
}

// use-completion.test-d.ts
function createTypedCompletion(parent: object) {
  const { complete } = useCompletion<TestBody>(parent, {
    body: { model: 'fast' },
  });

  assertType<
    Equal<
      Parameters<typeof complete>[1],
      CompletionRequestOptions<TestBody> | undefined
    >
  >();

  void complete('prompt', { body: { model: 'smart' } });
  void complete('prompt', {
    body: {
      // @ts-expect-error - model must match TestBody
      model: 'slow',
    },
  });
}

function createUntypedCompletion(parent: object) {
  const { complete } = useCompletion(parent, {
    body: { sessionId: 'session-id' },
  });

  void complete('prompt', { body: { model: 'fast' } });
}

assertType<Equal<ReturnType<typeof createTypedCompletion>, void>>();
assertType<Equal<ReturnType<typeof createUntypedCompletion>, void>>();

// sanity checks of the helper itself
// @ts-expect-error - Equal is false for different types
assertType<Equal<string, number>>();
type MaybeOptions = CompletionRequestOptions<TestBody> | undefined;
// @ts-expect-error - Equal distinguishes `T` from `T | undefined`
assertType<Equal<CompletionRequestOptions<TestBody>, MaybeOptions>>();
