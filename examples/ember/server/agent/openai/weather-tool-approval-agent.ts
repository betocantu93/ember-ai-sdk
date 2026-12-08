// Port of examples/ai-e2e-next/agent/openai/weather-tool-approval-agent.ts
import type { LanguageModelV4Prompt } from '@ai-sdk/provider';
import { weatherTool } from '../../tool/weather-tool.ts';
import { ToolLoopAgent, type InferAgentUIMessage } from 'ai';
import { model } from '../../model.ts';
import type { MockScript } from '../../mock-model.ts';

/** The tool calls since the last user message, with their results (if any), in order. */
function weatherCalls(prompt: LanguageModelV4Prompt) {
  const calls: Array<{ toolCallId: string; city: string; output?: unknown }> = [];
  let start = prompt.length;
  while (start > 0 && prompt[start - 1]!.role !== 'user') start--;
  for (const message of prompt.slice(start)) {
    if (message.role !== 'assistant' && message.role !== 'tool') continue;
    for (const part of message.content) {
      if (part.type === 'tool-call' && part.toolName === 'weather') {
        calls.push({ toolCallId: part.toolCallId, city: (part.input as { city: string }).city });
      } else if (part.type === 'tool-result' && part.toolName === 'weather') {
        const call = calls.find((c) => c.toolCallId === part.toolCallId);
        const output = part.output as { type: string; value?: unknown };
        if (call) call.output = output.type === 'json' ? output.value : output;
      }
    }
  }
  return calls;
}

function describe({ city, output }: { city: string; output?: unknown }): string {
  const result = output as
    | { state?: string; weather?: string; temperature?: number; type?: string; reason?: string; value?: unknown }
    | undefined;
  if (result?.state === 'ready') return `The weather in ${city} is ${result.weather} (${result.temperature}°F).`;
  if (result?.type === 'execution-denied') {
    return `The weather tool execution for ${city} was not approved${result.reason ? ` (${result.reason})` : ''}.`;
  }
  // a denial from an earlier request (an `output-denied` UI part) comes back as an error text
  if (result?.type === 'error-text') {
    return `The weather tool execution for ${city} was not approved (${String(result.value)}).`;
  }
  return `I could not get the weather for ${city}.`;
}

// what the mock model does: "weather in <city>[, <city> and <city>]" calls the weather tool once per
// city (San Francisco is approved automatically, New York denied by policy, any other city needs
// your approval); once the results are in, it answers with them, and never retries a denied call
const script: MockScript = ({ prompt, lastUserText }) => {
  const calls = weatherCalls(prompt);
  if (calls.length > 0) return { text: calls.map(describe).join(' ') };
  const cities = /weather in (.+)/i
    .exec(lastUserText)?.[1]
    ?.split(/,|\band\b/i)
    .map((city) => city.replace(/[?.!]/g, '').trim())
    .filter(Boolean);
  if (cities?.length) {
    return { toolCalls: cities.map((city) => ({ toolName: 'weather', input: { city } })) };
  }
  return {
    text: `You said: "${lastUserText}". This is a scripted mock model. Ask about the weather in a city: San Francisco is approved automatically, New York is denied by policy, and any other city asks for your approval.`,
  };
};

export const openaiWeatherToolApprovalAgent = new ToolLoopAgent({
  model: model('gpt-6-luna', script),
  // context engineering required to make sure the model does not retry
  // the tool execution if it is not approved for a particular tool call:
  instructions:
    'When a tool call was not approved by the user, ' +
    'do not retry the tool call with the same input.' +
    'Just say that the tool execution was not approved.' +
    'You can call a denied tool call with a different input.',
  tools: { weather: weatherTool },
  toolApproval: {
    weather: ({ city }) => {
      const cityLower = city.toLowerCase();
      if (cityLower.includes('san francisco') || cityLower === 'sf') {
        return 'approved';
      }

      if (cityLower.includes('new york') || cityLower === 'nyc') {
        return { type: 'denied', reason: 'blocked by policy' };
      }

      return 'user-approval';
    },
  },
});

export type OpenAIWeatherToolApprovalAgentUIMessage = InferAgentUIMessage<
  typeof openaiWeatherToolApprovalAgent
>;
