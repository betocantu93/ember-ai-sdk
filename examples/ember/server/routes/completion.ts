// Port of examples/sveltekit-openai/src/routes/api/completion/+server.ts
import { createUIMessageStreamResponse, streamText, toUIMessageStream } from 'ai';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';

const system = `
Generate a completion for the given prompt. Your completion should never start with the text of the prompt, but should continue the prompt in a natural way.
Your completion should provide a maximum of 100 additional words. Only provide completions you're highly confident are likely to be accurate.

Here are some examples:
- Prompt: "Hello,"
  Completion: "Hello, world!"
- Prompt: "The capital of France is"
  Completion: "The capital of France is Paris."
- Prompt: "We the people"
  Completion: "We the people of the United States, in order to form a more perfect union, establish justice, insure domestic tranquility, provide for the common defense, promote the general welfare, and secure the blessings of liberty to ourselves and our posterity, do ordain and establish this Constitution for the United States of America."

It is VERY IMPORTANT that your completion continues the prompt and does not repeat the prompt.
`;

const CONTINUATIONS: Array<[RegExp, string]> = [
  [/hello,?$/i, 'world!'],
  [/the capital of france is$/i, 'Paris.'],
  [
    /we the people$/i,
    'of the United States, in order to form a more perfect union, establish justice, insure domestic tranquility, provide for the common defense, promote the general welfare, and secure the blessings of liberty to ourselves and our posterity, do ordain and establish this Constitution for the United States of America.',
  ],
];

// what the mock model does: continues the prompt (known prompts from the system message, or a
// generic continuation)
const script: MockScript = ({ lastUserText }) => {
  const prompt = lastUserText.trim();
  const known = CONTINUATIONS.find(([pattern]) => pattern.test(prompt));
  return { text: known ? known[1] : 'and so the scripted mock model continues your sentence.' };
};

route('POST', '/api/completion', async (request) => {
  const { prompt } = await request.json();

  const result = streamText({
    model: model('gpt-6-astra', script),
    system,
    prompt,
    onError: (error) => {
      console.error(error);
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
});
