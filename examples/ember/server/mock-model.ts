/**
 * A scripted language model, so every example runs without an API key.
 *
 * Upstream's route handlers are ported nearly verbatim and call `streamText` / `streamObject` with
 * this model in place of `openai(...)`. A script looks at the prompt and returns what the model
 * "says" in this step: reasoning, text, sources and tool calls. The model streams it word by
 * word with `simulateReadableStream`, so the client sees the real UI message stream protocol.
 */
import type {
  LanguageModelV4CallOptions,
  LanguageModelV4Prompt,
  LanguageModelV4StreamPart,
} from '@ai-sdk/provider';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';

export interface MockStep {
  reasoning?: string;
  text?: string;
  sources?: Array<{ url: string; title?: string }>;
  toolCalls?: Array<{ toolName: string; input: unknown; dynamic?: boolean }>;
  /** Raw JSON text to stream (for structured output). */
  json?: unknown;
}

export type MockScript = (context: {
  prompt: LanguageModelV4Prompt;
  /** The text of the last user message. */
  lastUserText: string;
  /** Tool results since the last user message, by tool name. */
  toolResults: Array<{ toolName: string; output: unknown }>;
  options: LanguageModelV4CallOptions;
}) => MockStep;

export interface MockModelOptions {
  /** Delay between streamed chunks, in ms. */
  chunkDelayInMs?: number;
}

let delayOverride: number | undefined;

/** Change the streaming speed of every mock model (tests set it to 0). */
export function setMockChunkDelay(ms: number | undefined): void {
  delayOverride = ms;
}

function lastUserText(prompt: LanguageModelV4Prompt): string {
  for (let i = prompt.length - 1; i >= 0; i--) {
    const message = prompt[i]!;
    if (message.role === 'user') {
      return message.content
        .filter((part) => part.type === 'text')
        .map((part) => (part as { text: string }).text)
        .join(' ');
    }
  }
  return '';
}

function toolResultsSinceLastUser(prompt: LanguageModelV4Prompt) {
  const results: Array<{ toolName: string; output: unknown }> = [];
  for (let i = prompt.length - 1; i >= 0; i--) {
    const message = prompt[i]!;
    if (message.role === 'user') break;
    if (message.role === 'tool' || message.role === 'assistant') {
      for (const part of message.content) {
        if (part.type === 'tool-result') {
          const output = part.output as { type: string; value?: unknown };
          results.unshift({ toolName: part.toolName, output: 'value' in output ? output.value : output });
        }
      }
    }
  }
  return results;
}

/** Split text into word-sized chunks (keeping the spaces). */
export function words(text: string): string[] {
  return text.match(/\S+\s*|\s+/g) ?? [];
}

let counter = 0;

function partsFor(step: MockStep): LanguageModelV4StreamPart[] {
  const id = () => `mock-${++counter}`;
  const parts: LanguageModelV4StreamPart[] = [{ type: 'stream-start', warnings: [] }];
  if (step.reasoning) {
    const r = id();
    parts.push({ type: 'reasoning-start', id: r });
    for (const word of words(step.reasoning)) parts.push({ type: 'reasoning-delta', id: r, delta: word });
    parts.push({ type: 'reasoning-end', id: r });
  }
  for (const source of step.sources ?? []) {
    parts.push({ type: 'source', sourceType: 'url', id: id(), url: source.url, title: source.title });
  }
  const text = step.json !== undefined ? JSON.stringify(step.json, null, 2) : step.text;
  if (text) {
    const t = id();
    parts.push({ type: 'text-start', id: t });
    const chunks = step.json !== undefined ? (text.match(/[\s\S]{1,12}/g) ?? []) : words(text);
    for (const chunk of chunks) parts.push({ type: 'text-delta', id: t, delta: chunk });
    parts.push({ type: 'text-end', id: t });
  }
  for (const call of step.toolCalls ?? []) {
    const toolCallId = `call-${++counter}`;
    const input = JSON.stringify(call.input);
    parts.push({ type: 'tool-input-start', id: toolCallId, toolName: call.toolName, dynamic: call.dynamic });
    for (const chunk of input.match(/[\s\S]{1,8}/g) ?? []) {
      parts.push({ type: 'tool-input-delta', id: toolCallId, delta: chunk });
    }
    parts.push({ type: 'tool-input-end', id: toolCallId });
    parts.push({ type: 'tool-call', toolCallId, toolName: call.toolName, input, dynamic: call.dynamic });
  }
  const outputTokens = (text ?? '').length;
  parts.push({
    type: 'finish',
    finishReason: { unified: step.toolCalls?.length ? 'tool-calls' : 'stop', raw: undefined },
    usage: {
      inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
      outputTokens: { total: outputTokens, text: outputTokens, reasoning: undefined },
    },
  });
  return parts;
}

/** A `MockLanguageModelV4` that answers each call with `script`. */
export function mockModel(script: MockScript, { chunkDelayInMs = 25 }: MockModelOptions = {}) {
  return new MockLanguageModelV4({
    provider: 'mock',
    modelId: 'scripted',
    doStream: async (options) => {
      const step = script({
        prompt: options.prompt,
        lastUserText: lastUserText(options.prompt),
        toolResults: toolResultsSinceLastUser(options.prompt),
        options,
      });
      return {
        stream: simulateReadableStream({
          chunks: partsFor(step),
          initialDelayInMs: delayOverride ?? 200,
          chunkDelayInMs: delayOverride ?? chunkDelayInMs,
        }),
      };
    },
  });
}

/** A script that always answers with the same text. */
export const reply =
  (text: string | ((userText: string) => string)): MockScript =>
  ({ lastUserText }) => ({ text: typeof text === 'function' ? text(lastUserText) : text });
