// Port of examples/sveltekit-openai/src/routes/api/chat/+server.ts
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  isStepCount,
  toUIMessageStream,
} from 'ai';
import { z } from 'zod';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';

// what the mock model does: weather questions call the server tool, location questions ask for
// confirmation then call the client tool, anything else gets a canned answer
const script: MockScript = ({ lastUserText, toolResults }) => {
  const last = toolResults.at(-1);
  if (last?.toolName === 'getWeatherInformation') {
    return { text: `The weather is ${String(last.output)}.` };
  }
  if (last?.toolName === 'askForConfirmation') {
    return String(last.output).startsWith('Yes')
      ? { toolCalls: [{ toolName: 'getLocation', input: {} }] }
      : { text: 'Okay, I will not look up your location.' };
  }
  if (last?.toolName === 'getLocation') {
    return { text: `You are in ${String(last.output)}.` };
  }
  const city = /weather in ([\w\s]+)/i.exec(lastUserText)?.[1]?.trim();
  if (city) {
    return { toolCalls: [{ toolName: 'getWeatherInformation', input: { city } }] };
  }
  if (/where am i|location/i.test(lastUserText)) {
    return {
      toolCalls: [{ toolName: 'askForConfirmation', input: { message: 'Can I get your location?' } }],
    };
  }
  return {
    text: `You said: "${lastUserText}". This answer comes from a scripted mock model. Ask about the weather in Berlin, or where you are, to see tools.`,
  };
};

route('POST', '/api/chat', async (request) => {
  const { messages } = await request.json();

  const result = streamText({
    model: model('gpt-6-astra', script),
    messages: await convertToModelMessages(messages),
    stopWhen: isStepCount(5), // multi-steps for server-side tools
    tools: {
      // server-side tool with execute function:
      getWeatherInformation: {
        description: 'show the weather in a given city to the user',
        inputSchema: z.object({ city: z.string() }),
        execute: async ({ city: _ }: { city: string }) => {
          // Add artificial delay of 2 seconds
          await new Promise((resolve) => setTimeout(resolve, 2000));

          const weatherOptions = ['sunny', 'cloudy', 'rainy', 'snowy', 'windy'];
          return weatherOptions[Math.floor(Math.random() * weatherOptions.length)];
        },
      },
      // client-side tool that starts user interaction:
      askForConfirmation: {
        description: 'Ask the user for confirmation.',
        inputSchema: z.object({
          message: z.string().describe('The message to ask for confirmation.'),
        }),
      },
      // client-side tool that is automatically executed on the client:
      getLocation: {
        description: 'Get the user location. Always ask for confirmation before using this tool.',
        inputSchema: z.object({}),
      },
    },
    onError: (error) => {
      console.error(error);
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
});
