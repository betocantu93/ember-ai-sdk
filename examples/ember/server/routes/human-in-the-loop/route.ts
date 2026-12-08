// Port of examples/ai-e2e-next/app/api/chat/human-in-the-loop/route.ts
import {
  createUIMessageStreamResponse,
  streamText,
  createUIMessageStream,
  convertToModelMessages,
  isStepCount,
  toUIMessageStream,
} from 'ai';
import { processToolCalls } from './utils.ts';
import { tools } from './tools.ts';
import type { HumanInTheLoopUIMessage } from './types.ts';
import { model } from '../../model.ts';
import { route } from '../../router.ts';
import type { MockScript } from '../../mock-model.ts';

// what the mock model does: "weather in <city>" calls getWeatherInformation (no execute function:
// the page asks the user to confirm it), "time in <location>" calls getLocalTime (runs on the
// server without confirmation); then the model answers with the tool result
const script: MockScript = ({ lastUserText, toolResults }) => {
  const last = toolResults.at(-1);
  if (last?.toolName === 'getWeatherInformation') {
    return String(last.output).startsWith('Error')
      ? { text: 'You denied access to the weather tool, so I did not look up the weather.' }
      : { text: `${String(last.output)} (confirmed by you before the tool ran)` };
  }
  if (last?.toolName === 'getLocalTime') {
    return { text: `The local time is ${String(last.output)}.` };
  }
  const city = /weather in ([\w\s]+)/i.exec(lastUserText)?.[1]?.trim();
  if (city) {
    return { toolCalls: [{ toolName: 'getWeatherInformation', input: { city } }] };
  }
  const location = /time in ([\w\s]+)/i.exec(lastUserText)?.[1]?.trim();
  if (location) {
    return { toolCalls: [{ toolName: 'getLocalTime', input: { location } }] };
  }
  return {
    text: `You said: "${lastUserText}". This is a scripted mock model. Ask about the weather in a city (needs your confirmation) or the time in a city (runs without confirmation).`,
  };
};

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

route('POST', '/api/chat/human-in-the-loop', async (req) => {
  const { messages }: { messages: HumanInTheLoopUIMessage[] } =
    await req.json();

  const stream = createUIMessageStream({
    originalMessages: messages,
    execute: async ({ writer }) => {
      // Utility function to handle tools that require human confirmation
      // Checks for confirmation in last message and then runs associated tool
      const processedMessages = await processToolCalls(
        {
          messages,
          writer,
          tools,
        },
        {
          // type-safe object for tools without an execute function
          getWeatherInformation: async ({ city }) => {
            const conditions = ['sunny', 'cloudy', 'rainy', 'snowy'];
            return `The weather in ${city} is ${
              conditions[Math.floor(Math.random() * conditions.length)]
            }.`;
          },
        },
      );

      const result = streamText({
        model: model('gpt-6-astra', script),
        messages: await convertToModelMessages(processedMessages),
        tools,
        stopWhen: isStepCount(20),
      });

      writer.merge(
        toUIMessageStream({
          stream: result.stream,
          originalMessages: processedMessages,
        }),
      );
    },
    onStepFinish: ({ messages, responseMessage }) => {
      console.log('--- Step finished ---');
      console.log('Parts count:', responseMessage.parts.length);
      console.log('Messages:', JSON.stringify(messages, null, 2));
    },
    onFinish: () => {
      // save messages here
      console.log('Finished!');
    },
  });

  return createUIMessageStreamResponse({ stream });
});
