// Port of examples/nuxt-openai/server/api/use-chat-request.ts
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';

// what the mock model does: says how many messages it received (the client only sends the last one)
const script: MockScript = ({ prompt, lastUserText }) => {
  const count = prompt.filter((message) => message.role !== 'system').length;
  return {
    text: `The server received ${count} ${count === 1 ? 'message' : 'messages'}: "${lastUserText}". The client only sends the last message, so the server has to add the history itself.`,
  };
};

route('POST', '/api/use-chat-request', async (request) => {
  // Extract the `messages` from the body of the request
  const { message } = await request.json();

  // Implement your own logic here to add message history
  const previousMessages: UIMessage[] = [];
  const messages = [...previousMessages, message];

  // Call the language model
  const result = streamText({
    model: model('gpt-6-luna', script),
    messages: await convertToModelMessages(messages),
    async onEnd() {
      // Implement your own logic here, e.g. for storing messages
    },
  });

  // Respond with the stream
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
});
