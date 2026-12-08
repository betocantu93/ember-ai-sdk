// Port of examples/ai-e2e-next/app/api/chat/reasoning/route.ts
import type { OpenAILanguageModelResponsesOptions } from '@ai-sdk/openai';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
} from 'ai';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';

// what the mock model does: thinks out loud (a reasoning part, streamed first), then answers
const script: MockScript = ({ lastUserText }) => ({
  reasoning:
    `The user wrote "${lastUserText}". I should work out what they are asking before answering. ` +
    `This is a scripted mock model, so I will explain that the italic text above the answer is my ` +
    `reasoning summary, streamed as a separate reasoning part before the text part.`,
  text:
    `Here is my answer to "${lastUserText}": the reasoning above was streamed as a reasoning part, ` +
    `and this answer as a text part. With a real reasoning model (and reasoningSummary: 'detailed') ` +
    `the reasoning would be the model's own summary.`,
});

route('POST', '/api/chat/reasoning', async (req) => {
  const { messages } = await req.json();

  const result = streamText({
    model: model('gpt-5.4-nano', script),
    messages: await convertToModelMessages(messages),
    providerOptions: {
      openai: {
        reasoningSummary: 'detailed', // 'auto' for condensed or 'detailed' for comprehensive
      } satisfies OpenAILanguageModelResponsesOptions,
    },
    onEnd: ({ finalStep }) => {
      console.dir(finalStep.request.body, { depth: null });
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
});
