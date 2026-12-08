import type { FlexibleSchema, InferSchema } from 'ai';
import {
  StructuredObject,
  type StructuredObjectOptions,
} from './structured-object.ts';

export {
  Chat,
  EmberChatState,
  type ChatInit,
  type CreateUIMessage,
  type UIMessage,
} from './chat.ts';
export { Completion, type CompletionOptions } from './completion.ts';
export {
  StructuredObject,
  type StructuredObjectOptions,
} from './structured-object.ts';
export { AIContext, createAIContext } from './context.ts';
export {
  useChat,
  useCompletion,
  useObject,
  experimental_useObject,
} from './use.ts';
export {
  default as MessageParts,
  type MessagePartsSignature,
  type PartArgs,
  type PartComponent,
  type PartComponents,
  type PartForKey,
  type PartSignature,
  type PartOf,
} from './components/message-parts.gts';

// deprecated aliases, as in @ai-sdk/svelte
// note: declared here (instead of export aliases) so that the `@deprecated`
// tags are preserved in the bundled type declarations

/**
 * @deprecated Use `StructuredObject` instead.
 */
export const Experimental_StructuredObject = StructuredObject;
/**
 * @deprecated Use `StructuredObject` instead.
 */
export type Experimental_StructuredObject<
  SCHEMA extends FlexibleSchema,
  RESULT = InferSchema<SCHEMA>,
  INPUT = unknown,
> = StructuredObject<SCHEMA, RESULT, INPUT>;

/**
 * @deprecated Use `StructuredObjectOptions` instead.
 */
export type Experimental_StructuredObjectOptions<
  SCHEMA extends FlexibleSchema,
  RESULT = InferSchema<SCHEMA>,
> = StructuredObjectOptions<SCHEMA, RESULT>;
