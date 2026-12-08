// Port of examples/nuxt-openai/server/api/use-chat-tools.ts
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
} from 'ai';
import { z } from 'zod';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';
import type { LanguageModelV4Prompt } from '@ai-sdk/provider';

// Upstream's page does not set `sendAutomaticallyWhen`, so a client-side tool output (the
// confirmation, the location) is not sent back until the user sends the next message. The mock
// model therefore also continues from a tool result that ended the previous turn.
function pendingToolResult(prompt: LanguageModelV4Prompt) {
  const lastUser = prompt.findLastIndex((message) => message.role === 'user');
  const before = prompt[lastUser - 1];
  if (before?.role !== 'tool') return undefined;
  const result = before.content.findLast((part) => part.type === 'tool-result');
  if (!result) return undefined;
  const output = result.output as { type: string; value?: unknown };
  return { toolName: result.toolName, output: 'value' in output ? output.value : output };
}

// what the mock model does: weather questions call the server tool, location questions ask for
// confirmation then call the client tool, anything else gets a canned answer
const script: MockScript = ({ prompt, lastUserText, toolResults }) => {
  const last = toolResults.at(-1) ?? pendingToolResult(prompt);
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

route('POST', '/api/use-chat-tools', async (request) => {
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
        execute: async () => {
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
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
});
