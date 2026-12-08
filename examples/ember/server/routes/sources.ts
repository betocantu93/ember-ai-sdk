// Port of examples/ai-e2e-next/app/api/chat/sources/route.ts
//
// Upstream uses Anthropic's provider-executed web search tool (`anthropic.tools.webSearch_20250305()`).
// `@ai-sdk/anthropic` is not a dependency of the examples, so the tool definition is reproduced
// below (same id, input and output), and the mock model plays Anthropic's part: it "executes" the
// search itself (a provider-executed tool call + result) and cites the results as sources.
import { createProviderExecutedToolFactory } from '@ai-sdk/provider-utils';
import type { LanguageModelV4StreamPart } from '@ai-sdk/provider';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  wrapLanguageModel,
  type InferUITool,
  type UIDataTypes,
  type UIMessage,
} from 'ai';
import { z } from 'zod';
import { isRealProvider, model } from '../model.ts';
import { mockModel, type MockScript } from '../mock-model.ts';
import { route } from '../router.ts';

/** The shape of `@ai-sdk/anthropic`'s `anthropic.tools.webSearch_20250305`. */
const webSearch_20250305 = createProviderExecutedToolFactory<
  { query: string },
  Array<{
    url: string;
    title: string | null;
    pageAge: string | null;
    encryptedContent: string;
    type: 'web_search_result';
  }>,
  {
    maxUses?: number;
    allowedDomains?: string[];
    blockedDomains?: string[];
    userLocation?: { type: 'approximate'; city?: string; region?: string; country?: string; timezone?: string };
  }
>({
  id: 'anthropic.web_search_20250305',
  inputSchema: z.object({ query: z.string() }),
  outputSchema: z.array(
    z.object({
      url: z.string(),
      title: z.string().nullable(),
      pageAge: z.string().nullable(),
      encryptedContent: z.string(),
      type: z.literal('web_search_result'),
    }),
  ),
});

const anthropic = { tools: { webSearch_20250305 } };

export type SourcesChatMessage = UIMessage<
  never,
  UIDataTypes,
  {
    web_search: InferUITool<
      ReturnType<typeof anthropic.tools.webSearch_20250305>
    >;
  }
>;

// the "search results" of the mock (one without a title, to show the hostname fallback)
const RESULTS: Array<{ url: string; title?: string }> = [
  { url: 'https://ai-sdk.dev/docs/ai-sdk-ui/chatbot', title: 'Chatbot - AI SDK UI' },
  { url: 'https://guides.emberjs.com/release/', title: 'Ember.js Guides' },
  { url: 'https://developer.mozilla.org/en-US/docs/Web/API/ReadableStream' },
];

// what the mock model does: cites the search results as sources and answers
const script: MockScript = ({ lastUserText }) => ({
  sources: RESULTS,
  text:
    `I searched the web for "${lastUserText}" and found ${RESULTS.length} results. ` +
    `They are cited as source parts next to this answer (this is a scripted mock model, ` +
    `so the results are always the same).`,
});

// the mock model executes the web search itself, as Anthropic does: a provider-executed tool
// call and its result, streamed before the sources and the text
function withWebSearch(userText: () => string) {
  return wrapLanguageModel({
    model: mockModel(script),
    middleware: {
      specificationVersion: 'v4',
      wrapStream: async ({ doStream }) => {
        const { stream, ...rest } = await doStream();
        let counter = 0;
        return {
          ...rest,
          stream: stream.pipeThrough(
            new TransformStream<LanguageModelV4StreamPart, LanguageModelV4StreamPart>({
              transform(part, controller) {
                controller.enqueue(part);
                if (part.type !== 'stream-start') return;
                const toolCallId = `srvtoolu_mock_${++counter}`;
                controller.enqueue({
                  type: 'tool-call',
                  toolCallId,
                  toolName: 'web_search',
                  input: JSON.stringify({ query: userText() }),
                  providerExecuted: true,
                });
                controller.enqueue({
                  type: 'tool-result',
                  toolCallId,
                  toolName: 'web_search',
                  result: RESULTS.map((result) => ({
                    url: result.url,
                    title: result.title ?? null,
                    pageAge: null,
                    encryptedContent: 'mock',
                    type: 'web_search_result',
                  })),
                });
              },
            }),
          ),
        };
      },
    },
  });
}

function lastUserText(messages: UIMessage[]): string {
  const last = messages.filter((message) => message.role === 'user').at(-1);
  return (last?.parts ?? []).map((part) => (part.type === 'text' ? part.text : '')).join(' ');
}

route('POST', '/api/chat/sources', async (req) => {
  const { messages } = await req.json();

  const result = streamText({
    // upstream: anthropic('claude-sonnet-5-5')
    model: isRealProvider()
      ? model('claude-sonnet-5-5', script)
      : withWebSearch(() => lastUserText(messages)),
    tools: {
      web_search: anthropic.tools.webSearch_20250305({}),
    },
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendSources: true,
    }),
  });
});
