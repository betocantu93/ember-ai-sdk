// Port of examples/nuxt-openai/server/api/chat.ts
// Upstream serves it at /api/chat; ours is at /api/nuxt-chat because /api/chat is the sveltekit
// route (with tools). Used by the nuxt-chat, use-chat-attachments(-append), use-chat-messages and
// use-chat-throttle examples.
import { convertToModelMessages, createUIMessageStreamResponse, streamText, toUIMessageStream } from 'ai';
import { model } from '../model.ts';
import { route } from '../router.ts';
import type { MockScript } from '../mock-model.ts';

// what the mock model does: describes the files of the last user message, else answers with a
// canned text that says how much history it received
const script: MockScript = ({ prompt, lastUserText }) => {
  const last = prompt.findLast((message) => message.role === 'user');
  const files = last?.role === 'user' ? last.content.filter((part) => part.type === 'file') : [];
  if (files.length > 0) {
    const list = files.map((file) => `${file.filename ?? 'a file'} (${file.mediaType})`).join(', ');
    return {
      text: `I received ${files.length} ${files.length === 1 ? 'file' : 'files'}: ${list}. You wrote: "${lastUserText}". A scripted mock model cannot see images, but a real model would describe them here.`,
    };
  }
  const earlier = prompt.filter((message) => message.role !== 'system').length - 1;
  return {
    text: `You said: "${lastUserText}". This answer comes from a scripted mock model and streams word by word. ${
      earlier > 0
        ? `I can see ${earlier} earlier ${earlier === 1 ? 'message' : 'messages'} in this conversation.`
        : 'This is the first message of the conversation.'
    }`,
  };
};

route('POST', '/api/nuxt-chat', async (request) => {
  // Extract the `messages` from the body of the request
  const { messages } = await request.json();

  console.log('messages', messages);

  // Call the language model
  const result = streamText({
    model: model('gpt-6-luna', script),
    messages: await convertToModelMessages(messages),
    async onEnd() {
      // implement your own logic here, e.g. for storing messages
      // or recording token usage
    },
  });

  // Respond with the stream
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
});
