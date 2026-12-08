// Port of examples/ai-e2e-next/app/api/chat/dynamic-tools/route.ts
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  dynamicTool,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  type InferUITools,
  type ToolSet,
  type UIDataTypes,
  type UIMessage,
} from 'ai';
import { z } from 'zod';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';

// what the mock model does: "where am I" calls the dynamic currentLocation tool, "weather in
// <city>" calls the static getWeatherInformation tool (which fails until the chat has more than two
// assistant messages, as upstream), then the model answers with the tool result or the error
const script: MockScript = ({ lastUserText, toolResults }) => {
  const last = toolResults.at(-1);
  if (last?.toolName === 'currentLocation') {
    return { text: `You are in ${(last.output as { location: string }).location}.` };
  }
  if (last?.toolName === 'getWeatherInformation') {
    return String(last.output).includes('could not get weather information')
      ? { text: 'Sorry, I could not get the weather information. Please try again.' }
      : { text: `The weather is ${String(last.output)}.` };
  }
  const city = /weather in ([\w\s]+)/i.exec(lastUserText)?.[1]?.trim();
  if (city) {
    return { toolCalls: [{ toolName: 'getWeatherInformation', input: { city } }] };
  }
  if (/where am i|location/i.test(lastUserText)) {
    return { toolCalls: [{ toolName: 'currentLocation', input: {}, dynamic: true }] };
  }
  return {
    text: `You said: "${lastUserText}". This is a scripted mock model. Ask "Where am I?" for the dynamic tool, or about the weather in a city for the static one.`,
  };
};

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

const getWeatherInformationTool = tool({
  description: 'show the weather in a given city to the user',
  inputSchema: z.object({ city: z.string() }),
  execute: async (input: { city: string }, { messages }) => {
    // count the number of assistant messages. throw error if 2 or less
    const assistantMessageCount = messages.filter(
      message => message.role === 'assistant',
    ).length;

    if (assistantMessageCount <= 2) {
      throw new Error('could not get weather information');
    }

    // Add artificial delay of 5 seconds
    await new Promise(resolve => setTimeout(resolve, 5000));

    const weatherOptions = ['sunny', 'cloudy', 'rainy', 'snowy', 'windy'];
    return weatherOptions[Math.floor(Math.random() * weatherOptions.length)];
  },
});

const staticTools = {
  // server-side tool with execute function:
  getWeatherInformation: getWeatherInformationTool,
} as const;

export type ToolsMessage = UIMessage<
  never,
  UIDataTypes,
  InferUITools<typeof staticTools>
>;

function dynamicTools(): ToolSet {
  return {
    currentLocation: dynamicTool({
      description: 'Get the current location.',
      inputSchema: z.object({}),
      execute: async () => {
        const locations = ['New York', 'London', 'Paris'];
        return {
          location: locations[Math.floor(Math.random() * locations.length)],
        };
      },
    }),
  };
}

route('POST', '/api/chat/dynamic-tools', async (req) => {
  const { messages } = await req.json();

  const result = streamText({
    model: model('gpt-6-astra', script),
    messages: await convertToModelMessages(messages),
    stopWhen: isStepCount(5), // multi-steps for server-side tools
    tools: {
      ...staticTools,
      ...dynamicTools(),
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      //  originalMessages: messages, //add if you want to have correct ids
      onFinish: options => {
        console.log('onFinish', options);
      },
    }),
  });
});
