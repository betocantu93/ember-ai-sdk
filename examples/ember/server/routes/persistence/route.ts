// Port of examples/ai-e2e-next/app/api/chat/persistence/route.ts
import { saveChat } from '../../util/chat-store.ts';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { model } from '../../model.ts';
import { route } from '../../router.ts';
import type { MockScript } from '../../mock-model.ts';

// what the mock model does: answers with what it remembers of the conversation, so reloading the
// page and continuing shows the chat was saved
const script: MockScript = ({ prompt, lastUserText }) => {
  const userTurns = prompt.filter(message => message.role === 'user').length;
  return {
    text:
      `You said: "${lastUserText}". This is message ${userTurns} of this chat; it is saved after ` +
      `every answer, so you can reload the page and continue where you left off.`,
  };
};

route('POST', '/api/chat/persistence', async (req) => {
  // upstream destructures `chatId`, but `DefaultChatTransport` sends the chat id as `id`
  const { messages, id: chatId }: { messages: UIMessage[]; id: string } =
    await req.json();

  const result = streamText({
    model: model('gpt-6-luna', script),
    messages: await convertToModelMessages(messages),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      onFinish: ({ messages }) => {
        void saveChat({ chatId, messages });
      },
    }),
  });
});
