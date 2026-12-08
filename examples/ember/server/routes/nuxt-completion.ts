// Port of examples/nuxt-openai/server/api/completion.ts
// Upstream serves it at /api/completion, like the sveltekit route (which adds a system prompt that
// makes the model continue the prompt); ours is at /api/nuxt-completion.
import { createUIMessageStreamResponse, streamText, toUIMessageStream } from 'ai';
import { model } from '../model.ts';
import { route } from '../router.ts';
import { reply } from '../mock-model.ts';

// what the mock model does: answers the prompt with a canned text
const script = reply(
  (prompt) =>
    `You asked: "${prompt}". This completion comes from a scripted mock model, streamed word by word as a UI message stream.`,
);

route('POST', '/api/nuxt-completion', async (request) => {
  // Extract the `prompt` from the body of the request
  const { prompt } = await request.json();

  // Ask OpenAI for a streaming chat completion given the prompt
  const result = streamText({
    model: model('gpt-6-astra', script),
    prompt,
  });

  // Respond with the stream
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
});
