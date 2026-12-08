import { module, test } from 'qunit';
import { Chat } from '#src/index.ts';
import type { ChatTransport, UIMessage, UIMessageChunk } from 'ai';
import { waitFor, check } from '../helpers/expect.ts';

// Ember additions (not in the upstream adapters' tests)
module('Chat (Ember)', function () {
  test('resume: true resumes the stream after construction', async function (assert) {
    const calls: string[] = [];
    const transport: ChatTransport<UIMessage> = {
      sendMessages: () => Promise.reject(new Error('not used')),
      reconnectToStream: ({ chatId }) => {
        calls.push(chatId);
        return Promise.resolve(
          new ReadableStream<UIMessageChunk>({
            start(controller) {
              controller.enqueue({ type: 'start', messageId: 'resumed' });
              controller.enqueue({ type: 'text-start', id: '0' });
              controller.enqueue({
                type: 'text-delta',
                id: '0',
                delta: 'back',
              });
              controller.enqueue({ type: 'text-end', id: '0' });
              controller.enqueue({ type: 'finish' });
              controller.close();
            },
          }),
        );
      },
    };
    const chat = new Chat({ id: 'c1', transport, resume: true });
    assert.deepEqual(calls, [], 'not synchronously (safe during render)');
    await waitFor(() =>
      check(chat.messages.length === 1 && chat.status === 'ready'),
    );
    assert.deepEqual(calls, ['c1']);
    assert.strictEqual(chat.messages[0]!.id, 'resumed');
  });
});
