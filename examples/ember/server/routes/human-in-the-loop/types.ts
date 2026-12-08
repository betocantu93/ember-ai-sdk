// Port of examples/ai-e2e-next/app/api/chat/human-in-the-loop/types.ts
import type { InferUITools, UIDataTypes, UIMessage } from 'ai';
import type { tools } from './tools.ts';

export type MyTools = InferUITools<typeof tools>;

// Define custom message type with data part schemas
export type HumanInTheLoopUIMessage = UIMessage<
  never, // metadata type
  UIDataTypes,
  MyTools
>;
