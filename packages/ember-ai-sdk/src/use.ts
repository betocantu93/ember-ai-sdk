/**
 * Lifetime helpers: create a `Chat`, `Completion` or `StructuredObject` tied to a parent
 * (a component, service or route). In-flight requests stop when the parent is destroyed, and
 * completions/objects with the same `id` share state across the parent's owner (the app), like
 * React's `useCompletion`/`useObject` sharing through SWR.
 *
 * ```ts
 * class MyChat extends Component {
 *   chat = useChat(this, { transport: new DefaultChatTransport({ api: '/api/chat' }) });
 * }
 * ```
 */
import { registerDestructor } from '@ember/destroyable';
import { getOwner } from '@ember/owner';
import type { FlexibleSchema, InferSchema } from 'ai';
import type { UIMessage } from 'ai';
import { Chat, type ChatInit } from './chat.ts';
import { Completion, type CompletionOptions } from './completion.ts';
import { contextFor } from './context.ts';
import {
  StructuredObject,
  type StructuredObjectOptions,
} from './structured-object.ts';

function sharingContext(parent: object) {
  return contextFor(getOwner(parent) ?? parent);
}

export function useChat<UI_MESSAGE extends UIMessage = UIMessage>(
  parent: object,
  init: ChatInit<UI_MESSAGE> = {},
): Chat<UI_MESSAGE> {
  const chat = new Chat<UI_MESSAGE>(init);
  registerDestructor(parent, () => chat.detach());
  return chat;
}

export function useCompletion<BODY extends object = object>(
  parent: object,
  options: CompletionOptions<NoInfer<BODY>> = {},
): Completion<BODY> {
  const completion = new Completion<BODY>({
    context: sharingContext(parent),
    ...options,
  });
  registerDestructor(parent, () => completion.stop());
  return completion;
}

export function useObject<
  SCHEMA extends FlexibleSchema,
  RESULT = InferSchema<SCHEMA>,
  INPUT = unknown,
>(
  parent: object,
  options: StructuredObjectOptions<SCHEMA, RESULT>,
): StructuredObject<SCHEMA, RESULT, INPUT> {
  const object = new StructuredObject<SCHEMA, RESULT, INPUT>({
    context: sharingContext(parent),
    ...options,
  });
  registerDestructor(parent, () => object.stop());
  return object;
}

/** @deprecated Use `useObject` instead. */
export const experimental_useObject = useObject;
