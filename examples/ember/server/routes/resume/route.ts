// Port of examples/ai-e2e-next/app/api/chat/resume/route.ts
import {
  appendMessageToChat,
  appendStreamId,
  saveChat,
} from '../../util/chat-store.ts';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
// upstream: `resumable-stream` (redis); here an in-memory registry, see its comment for the limits
import { createResumableStreamContext } from '../../util/resumable-stream.ts';
import { model } from '../../model.ts';
import { route } from '../../router.ts';
import type { MockScript } from '../../mock-model.ts';

const NUMBERS = [
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen',
  'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five',
  'twenty-six', 'twenty-seven', 'twenty-eight', 'twenty-nine', 'thirty',
];

// what the mock model does: a long, slow answer, so there is time to open the chat in another
// tab (or reload it) while it streams and watch the stream resume
const script: MockScript = ({ lastUserText }) => ({
  text:
    `You said: "${lastUserText}". This is a long answer from a scripted mock model, streamed slowly ` +
    `so you can open the chat id link in a new tab while it is still streaming. Counting to thirty: ` +
    `${NUMBERS.join(', ')}. Done.`,
});

route('POST', '/api/chat/resume', async (req) => {
  // upstream destructures `chatId`, but `DefaultChatTransport` sends the chat id as `id`
  const { id: chatId, messages }: { id: string; messages: UIMessage[] } =
    await req.json();

  const streamId = generateId();

  const recentUserMessage = messages
    .filter(message => message.role === 'user')
    .at(-1);

  if (!recentUserMessage) {
    throw new Error('No recent user message found');
  }

  await appendMessageToChat({ chatId, message: recentUserMessage });
  await appendStreamId({ chatId, streamId });

  const result = streamText({
    model: model('gpt-6-astra', script, { chunkDelayInMs: 80 }),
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
    async consumeSseStream({ stream }) {
      // send the sse stream into a resumable stream sink as well:
      const streamContext = createResumableStreamContext({ waitUntil: null });
      await streamContext.createNewResumableStream(streamId, () => stream);
    },
  });
});
