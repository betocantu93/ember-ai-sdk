// Port of examples/ai-e2e-next/app/api/chat/data-ui-parts/route.ts
import { delay } from '@ai-sdk/provider-utils';
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
} from 'ai';
import { z } from 'zod';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';

// what the mock model does: "weather in <city>" calls the weather tool (which streams data-weather
// parts while it runs), then the model answers with its result; anything else gets a hint
const script: MockScript = ({ lastUserText, toolResults }) => {
  const last = toolResults.at(-1);
  if (last?.toolName === 'weather') {
    const { city, weather } = last.output as { city: string; weather: string };
    return { text: `The weather in ${city} is ${weather}.` };
  }
  const city = /weather in ([\w\s]+)/i.exec(lastUserText)?.[1]?.trim();
  if (city) {
    return { toolCalls: [{ toolName: 'weather', input: { city } }] };
  }
  return {
    text: `You said: "${lastUserText}". This is a scripted mock model. Ask about the weather in a city (for example "What is the weather in Berlin?") to see data parts.`,
  };
};

route('POST', '/api/chat/data-ui-parts', async (req) => {
  const { messages } = await req.json();
  const modelMessages = await convertToModelMessages(messages);

  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      const result = streamText({
        model: model('gpt-6-astra', script),
        stopWhen: isStepCount(2),
        tools: {
          weather: {
            description: 'Get the weather in a city',
            inputSchema: z.object({
              city: z.string(),
            }),
            execute: async ({ city }, { toolCallId }) => {
              // update display
              writer.write({
                type: 'data-weather',
                id: toolCallId,
                data: { city, status: 'loading' },
              });

              await delay(2000); // fake delay
              const weather = 'sunny';

              // update display
              writer.write({
                type: 'data-weather',
                id: toolCallId,
                data: { city, weather, status: 'success' },
              });

              // for LLM roundtrip
              return { city, weather };
            },
          },
        },
        messages: modelMessages,
      });

      writer.merge(toUIMessageStream({ stream: result.stream }));
    },
  });

  return createUIMessageStreamResponse({ stream });
});
