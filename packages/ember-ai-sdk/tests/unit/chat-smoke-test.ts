import { module, test } from 'qunit';
import { mockId } from '@ai-sdk/provider-utils/test';
import type { UIMessageChunk } from 'ai';
import { Chat } from '#src/index.ts';
import { createTestServer, setupTestServer, TestResponseController } from '../helpers/test-server.ts';
import { assertMatches, objectContaining, waitFor, check } from '../helpers/expect.ts';

function formatChunk(part: UIMessageChunk) {
  return `data: ${JSON.stringify(part)}\n\n`;
}

const server = createTestServer({ '/api/chat': {} });

module('smoke', function (hooks) {
  setupTestServer(hooks, server);
  let chat: Chat;
  hooks.beforeEach(() => {
    chat = new Chat({ generateId: mockId() });
  });

  test('should correctly manage streamed response in messages', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({ type: 'text-start', id: '0' }),
        formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
        formatChunk({ type: 'text-delta', id: '0', delta: ',' }),
        formatChunk({ type: 'text-delta', id: '0', delta: ' world' }),
        formatChunk({ type: 'text-delta', id: '0', delta: '.' }),
        formatChunk({ type: 'text-end', id: '0' }),
      ],
    };
    await chat.sendMessage({ parts: [{ text: 'hi', type: 'text' }] });
    assertMatches(assert, chat.messages.at(0), objectContaining({ role: 'user', parts: [{ text: 'hi', type: 'text' }] }));
    assertMatches(
      assert,
      chat.messages.at(1),
      objectContaining({ role: 'assistant', parts: [{ type: 'text', text: 'Hello, world.', state: 'done' }] }),
    );
  });

  test('should show status', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/chat'].response = { type: 'controlled-stream', controller };
    const appendOperation = chat.sendMessage({ role: 'user', parts: [{ text: 'hi', type: 'text' }] });
    await waitFor(() => check(chat.status === 'submitted'));
    void controller.write(formatChunk({ type: 'text-start', id: '0' }));
    void controller.write(formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }));
    void controller.write(formatChunk({ type: 'text-end', id: '0' }));
    await waitFor(() => check(chat.status === 'streaming'));
    void controller.close();
    await appendOperation;
    assert.strictEqual(chat.status, 'ready');
  });
});
