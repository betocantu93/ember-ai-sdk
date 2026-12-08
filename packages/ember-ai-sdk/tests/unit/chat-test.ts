/**
 * Port of @ai-sdk/svelte `src/chat.svelte.test.ts` (vercel/ai f6c4ee45), test for test, same names.
 */
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render } from '@ember/test-helpers';
import Component from '@glimmer/component';
import { setComponentTemplate } from '@ember/component';
import { precompileTemplate } from '@ember/template-compilation';
import { mockId } from '@ai-sdk/provider-utils/test';
import {
  DefaultChatTransport,
  isStaticToolUIPart,
  TextStreamChatTransport,
  type ChatTransport,
  type UIMessage,
  type UIMessageChunk,
} from 'ai';
import { Chat } from '#src/index.ts';
import {
  createTestServer,
  setupTestServer,
  TestResponseController,
} from '../helpers/test-server.ts';
import {
  any,
  assertMatches,
  check,
  fn,
  objectContaining,
  waitFor,
} from '../helpers/expect.ts';
import {
  assertCalledExactlyOnceWith,
  assertStrictMatches,
  createFileList,
  formatChunk,
  promiseWithResolvers,
  waitForMatch,
} from '../helpers/chat-test-helpers.ts';

const server = createTestServer({
  '/api/chat': {},
});

module('data protocol stream', function (hooks) {
  setupTestServer(hooks, server);
  let chat: Chat;

  hooks.beforeEach(() => {
    chat = new Chat({
      generateId: mockId(),
    });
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

    await chat.sendMessage({
      parts: [{ text: 'hi', type: 'text' }],
    });
    assertMatches(
      assert,
      chat.messages.at(0),
      objectContaining({
        role: 'user',
        parts: [{ text: 'hi', type: 'text' }],
      }),
    );

    assertMatches(
      assert,
      chat.messages.at(1),
      objectContaining({
        role: 'assistant',
        parts: [{ type: 'text', text: 'Hello, world.', state: 'done' }],
      }),
    );
  });

  test('should show error response when there is a server error', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'error',
      status: 404,
      body: 'Not found',
    };

    await chat.sendMessage({
      text: 'hi',
    });
    assert.true(chat.error instanceof Error);
    assert.strictEqual(chat.error?.message, 'Not found');
  });

  test('should show error response when there is a streaming error', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({
          type: 'error',
          errorText: 'custom error message',
        }),
      ],
    };

    await chat.sendMessage({
      role: 'user',
      parts: [{ text: 'hi', type: 'text' }],
    });
    assert.true(chat.error instanceof Error);
    assert.strictEqual(chat.error?.message, 'custom error message');
  });

  module('status', function () {
    test('should show status', async function (assert) {
      const controller = new TestResponseController();
      server.urls['/api/chat'].response = {
        type: 'controlled-stream',
        controller,
      };

      const appendOperation = chat.sendMessage({
        role: 'user',
        parts: [{ text: 'hi', type: 'text' }],
      });
      await waitForMatch(assert, () => chat.status, 'submitted');
      void controller.write(formatChunk({ type: 'text-start', id: '0' }));
      void controller.write(
        formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
      );
      void controller.write(formatChunk({ type: 'text-end', id: '0' }));
      await waitForMatch(assert, () => chat.status, 'streaming');
      void controller.close();
      await appendOperation;
      assert.strictEqual(chat.status, 'ready');
    });

    test('should set status to error when there is a server error', async function (assert) {
      server.urls['/api/chat'].response = {
        type: 'error',
        status: 404,
        body: 'Not found',
      };

      const sent = chat.sendMessage({
        role: 'user',
        parts: [{ text: 'hi', type: 'text' }],
      });
      await waitForMatch(assert, () => chat.status, 'error');
      // (not awaited upstream; awaited here so the request does not outlive the test server)
      await sent;
    });
  });

  test('should invoke onFinish when the stream finishes', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({ type: 'text-start', id: '0' }),
        formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
        formatChunk({ type: 'text-delta', id: '0', delta: ',' }),
        formatChunk({ type: 'text-delta', id: '0', delta: ' world' }),
        formatChunk({ type: 'text-delta', id: '0', delta: '.' }),
        formatChunk({ type: 'text-end', id: '0' }),
        formatChunk({
          type: 'finish',
          messageMetadata: {
            example: 'metadata',
          },
        }),
      ],
    };

    const onFinish = fn();
    const chatWithOnFinish = new Chat({
      onFinish,
      generateId: mockId(),
    });
    await chatWithOnFinish.sendMessage({
      role: 'user',
      parts: [{ text: 'hi', type: 'text' }],
    });

    assertCalledExactlyOnceWith(assert, onFinish, {
      isAbort: false,
      isDisconnect: false,
      isError: false,
      message: {
        id: 'id-1',
        metadata: {
          example: 'metadata',
        },
        parts: [
          {
            text: 'Hello, world.',
            type: 'text',
            state: 'done',
          },
        ],
        role: 'assistant',
      },
      messages: [
        {
          id: 'id-0',
          metadata: undefined,
          parts: [
            {
              text: 'hi',
              type: 'text',
            },
          ],
          role: 'user',
        },
        {
          id: 'id-1',
          metadata: {
            example: 'metadata',
          },
          parts: [
            {
              text: 'Hello, world.',
              type: 'text',
              state: 'done',
            },
          ],
          role: 'assistant',
        },
      ],
    });
  });

  module('id', function () {
    test('should send the id to the server', async function (assert) {
      server.urls['/api/chat'].response = {
        type: 'stream-chunks',
        chunks: ['0:"Hello"\n', '0:","\n', '0:" world"\n', '0:"."\n'],
      };

      await chat.sendMessage({
        role: 'user',
        parts: [{ text: 'hi', type: 'text' }],
      });

      assertStrictMatches(assert, await server.calls[0]!.requestBodyJson, {
        id: 'id-2',
        messages: [
          {
            id: 'id-0',
            parts: [
              {
                text: 'hi',
                type: 'text',
              },
            ],
            role: 'user',
          },
        ],
        trigger: 'submit-message',
      });
    });
  });
});

module('text stream', function (hooks) {
  setupTestServer(hooks, server);
  let chat: Chat;

  hooks.beforeEach(() => {
    const generateId = mockId();

    chat = new Chat({
      generateId,
      transport: new TextStreamChatTransport({
        api: '/api/chat',
      }),
    });
  });

  test('should show streamed response', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: ['Hello', ',', ' world', '.'],
    };

    await chat.sendMessage({
      role: 'user',
      parts: [{ text: 'hi', type: 'text' }],
    });

    assertStrictMatches(assert, chat.messages, [
      {
        id: 'id-0',
        metadata: undefined,
        parts: [
          {
            text: 'hi',
            type: 'text',
          },
        ],
        role: 'user',
      },
      {
        id: 'id-1',
        metadata: undefined,
        parts: [
          {
            type: 'step-start',
          },
          {
            providerMetadata: undefined,
            state: 'done',
            text: 'Hello, world.',
            type: 'text',
          },
        ],
        role: 'assistant',
      },
    ]);
  });

  test('should have stable message ids', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/chat'].response = {
      type: 'controlled-stream',
      controller,
    };

    const appendOperation = chat.sendMessage({
      role: 'user',
      parts: [{ text: 'hi', type: 'text' }],
    });
    void controller.write('He');

    await waitForMatch(
      assert,
      () => chat.messages.at(1),
      objectContaining({
        id: any(String),
        role: 'assistant',
        metadata: undefined,
        parts: [
          { type: 'step-start' },
          { text: 'He', type: 'text', state: 'streaming' },
        ],
      }),
      { strict: false },
    );
    const id = chat.messages.at(1)?.id;

    void controller.write('llo');
    void controller.close();
    await appendOperation;

    assert.notStrictEqual(id, undefined);
    assertMatches(
      assert,
      chat.messages.at(1),
      objectContaining({
        id,
        role: 'assistant',
      }),
    );
  });

  test('should invoke onFinish when the stream finishes', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: ['Hello', ',', ' world', '.'],
    };

    const onFinish = fn();
    const chatWithOnFinish = new Chat({
      onFinish,
      transport: new TextStreamChatTransport({
        api: '/api/chat',
      }),
    });
    await chatWithOnFinish.sendMessage({
      role: 'user',
      parts: [{ text: 'hi', type: 'text' }],
    });

    assertCalledExactlyOnceWith(assert, onFinish, {
      isAbort: false,
      isDisconnect: false,
      isError: false,
      message: {
        id: any(String),
        role: 'assistant',
        metadata: undefined,
        parts: [
          { type: 'step-start' },
          { text: 'Hello, world.', type: 'text', state: 'done' },
        ],
      },
      messages: [
        {
          id: any(String),
          role: 'user',
          metadata: undefined,
          parts: [{ text: 'hi', type: 'text' }],
        },
        {
          id: any(String),
          role: 'assistant',
          metadata: undefined,
          parts: [
            { type: 'step-start' },
            { text: 'Hello, world.', type: 'text', state: 'done' },
          ],
        },
      ],
    });
  });
});

module('onToolCall', function (hooks) {
  setupTestServer(hooks, server);
  let resolve: () => void;
  let toolCallPromise: Promise<void>;
  let chat: Chat;

  hooks.beforeEach(() => {
    ({ resolve, promise: toolCallPromise } = promiseWithResolvers<void>());

    chat = new Chat({
      async onToolCall({ toolCall }) {
        await toolCallPromise;

        void chat.addToolOutput({
          tool: 'test-tool',
          toolCallId: toolCall.toolCallId,
          output: `test-tool-response: ${toolCall.toolName} ${toolCall.toolCallId} ${JSON.stringify(toolCall.input)}`,
        });
      },
    });
  });

  test("should invoke onToolCall when a tool call is received from the server's response", async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({
          type: 'tool-input-available',
          toolCallId: 'tool-call-0',
          toolName: 'test-tool',
          input: { testArg: 'test-value' },
        }),
      ],
    };

    const appendOperation = chat.sendMessage({ text: 'hi' });

    await waitForMatch(
      assert,
      () => chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'input-available',
          errorText: undefined,
          rawInput: undefined,
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 'test-value' },
          output: undefined,
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );

    resolve();
    await appendOperation;

    assertStrictMatches(
      assert,
      chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'output-available',
          errorText: undefined,
          rawInput: undefined,
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 'test-value' },
          output:
            'test-tool-response: test-tool tool-call-0 {"testArg":"test-value"}',
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );
  });
});

module('tool invocations', function (hooks) {
  setupTestServer(hooks, server);
  let chat: Chat;

  hooks.beforeEach(() => {
    const generateId = mockId();
    chat = new Chat({
      generateId,
      transport: new DefaultChatTransport({
        api: '/api/chat',
      }),
    });
  });

  test('should display partial tool call, tool call, and tool result', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/chat'].response = {
      type: 'controlled-stream',
      controller,
    };

    const appendOperation = chat.sendMessage({
      role: 'user',
      parts: [{ text: 'hi', type: 'text' }],
    });

    void controller.write(
      formatChunk({
        type: 'tool-input-start',
        toolCallId: 'tool-call-0',
        toolName: 'test-tool',
      }),
    );

    await waitForMatch(
      assert,
      () => chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'input-streaming',
          errorText: undefined,
          rawInput: undefined,
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: undefined,
          output: undefined,
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );

    void controller.write(
      formatChunk({
        type: 'tool-input-delta',
        toolCallId: 'tool-call-0',
        inputTextDelta: '{"testArg":"t',
      }),
    );

    await waitForMatch(
      assert,
      () => chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'input-streaming',
          errorText: undefined,
          rawInput: '{"testArg":"t',
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 't' },
          output: undefined,
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );

    void controller.write(
      formatChunk({
        type: 'tool-input-delta',
        toolCallId: 'tool-call-0',
        inputTextDelta: 'est-value"}}',
      }),
    );

    await waitForMatch(
      assert,
      () => chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'input-streaming',
          errorText: undefined,
          rawInput: '{"testArg":"test-value"}}',
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 'test-value' },
          output: undefined,
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );

    void controller.write(
      formatChunk({
        type: 'tool-input-available',
        toolCallId: 'tool-call-0',
        toolName: 'test-tool',
        input: { testArg: 'test-value' },
      }),
    );

    await waitForMatch(
      assert,
      () => chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'input-available',
          errorText: undefined,
          rawInput: undefined,
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 'test-value' },
          output: undefined,
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );

    void controller.write(
      formatChunk({
        type: 'tool-output-available',
        toolCallId: 'tool-call-0',
        output: 'test-result',
      }),
    );
    void controller.close();
    await appendOperation;

    assertStrictMatches(
      assert,
      chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'output-available',
          errorText: undefined,
          rawInput: undefined,
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 'test-value' },
          output: 'test-result',
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );
  });

  test('should display partial tool call and tool result (when there is no tool call streaming)', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/chat'].response = {
      type: 'controlled-stream',
      controller,
    };

    const appendOperation = chat.sendMessage({ text: 'hi' });

    void controller.write(
      formatChunk({
        type: 'tool-input-available',
        toolCallId: 'tool-call-0',
        toolName: 'test-tool',
        input: { testArg: 'test-value' },
      }),
    );

    await waitForMatch(
      assert,
      () => chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'input-available',
          errorText: undefined,
          rawInput: undefined,
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 'test-value' },
          output: undefined,
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );

    void controller.write(
      formatChunk({
        type: 'tool-output-available',
        toolCallId: 'tool-call-0',
        output: 'test-result',
      }),
    );
    void controller.close();

    await appendOperation;

    assertStrictMatches(
      assert,
      chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'output-available',
          errorText: undefined,
          rawInput: undefined,
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 'test-value' },
          output: 'test-result',
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );
  });

  test('should update tool call to result when addToolOutput is called', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({
          type: 'tool-input-available',
          toolCallId: 'tool-call-0',
          toolName: 'test-tool',
          input: { testArg: 'test-value' },
        }),
      ],
    };

    await chat.sendMessage({
      text: 'hi',
    });

    await waitForMatch(
      assert,
      () => chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'input-available',
          errorText: undefined,
          rawInput: undefined,
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 'test-value' },
          output: undefined,
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );

    void chat.addToolOutput({
      tool: 'test-tool',
      toolCallId: 'tool-call-0',
      output: 'test-result',
    });

    await waitForMatch(
      assert,
      () => chat.messages.at(1)?.parts.filter(isStaticToolUIPart),
      [
        {
          state: 'output-available',
          errorText: undefined,
          rawInput: undefined,
          toolCallId: 'tool-call-0',
          type: 'tool-test-tool',
          input: { testArg: 'test-value' },
          output: 'test-result',
          providerExecuted: undefined,
          preliminary: undefined,
          title: undefined,
        },
      ],
    );
  });
});

module('file attachments with data url', function (hooks) {
  setupTestServer(hooks, server);
  let chat: Chat;

  hooks.beforeEach(() => {
    chat = new Chat({
      generateId: mockId(),
    });
  });

  test('should handle text file attachment and submission', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({
          type: 'text-start',
          id: '0',
        }),
        formatChunk({
          type: 'text-delta',
          id: '0',
          delta: 'Response to message with text attachment',
        }),
        formatChunk({
          type: 'text-end',
          id: '0',
        }),
      ],
    };

    await chat.sendMessage({
      text: 'Message with text attachment',
      files: createFileList(
        new File(['test file content'], 'test.txt', {
          type: 'text/plain',
        }),
      ),
    });

    assertStrictMatches(assert, chat.messages, [
      {
        id: 'id-0',
        metadata: undefined,
        parts: [
          {
            filename: 'test.txt',
            mediaType: 'text/plain',
            type: 'file',
            url: 'data:text/plain;base64,dGVzdCBmaWxlIGNvbnRlbnQ=',
          },
          {
            text: 'Message with text attachment',
            type: 'text',
          },
        ],
        role: 'user',
      },
      {
        id: 'id-1',
        metadata: undefined,
        parts: [
          {
            providerMetadata: undefined,
            state: 'done',
            text: 'Response to message with text attachment',
            type: 'text',
          },
        ],
        role: 'assistant',
      },
    ]);

    assertStrictMatches(assert, await server.calls[0]!.requestBodyJson, {
      id: 'id-2',
      messages: [
        {
          id: 'id-0',
          parts: [
            {
              filename: 'test.txt',
              mediaType: 'text/plain',
              type: 'file',
              url: 'data:text/plain;base64,dGVzdCBmaWxlIGNvbnRlbnQ=',
            },
            {
              text: 'Message with text attachment',
              type: 'text',
            },
          ],
          role: 'user',
        },
      ],
      trigger: 'submit-message',
    });
  });

  test('should handle image file attachment and submission', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({
          type: 'text-start',
          id: '0',
        }),
        formatChunk({
          type: 'text-delta',
          id: '0',
          delta: 'Response to message with image attachment',
        }),
        formatChunk({
          type: 'text-end',
          id: '0',
        }),
      ],
    };

    await chat.sendMessage({
      text: 'Message with image attachment',
      files: createFileList(
        new File(['test image content'], 'test.png', {
          type: 'image/png',
        }),
      ),
    });

    assertStrictMatches(
      assert,
      chat.messages,
      imageAttachmentMessages('Message with image attachment'),
    );

    assertStrictMatches(
      assert,
      await server.calls[0]!.requestBodyJson,
      imageAttachmentRequestBody('Message with image attachment'),
    );
  });
});

module('file attachments with url', function (hooks) {
  setupTestServer(hooks, server);
  let chat: Chat;

  hooks.beforeEach(() => {
    chat = new Chat({
      generateId: mockId(),
    });
  });

  test('should handle image file attachment and submission', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({
          type: 'text-start',
          id: '0',
        }),
        formatChunk({
          type: 'text-delta',
          id: '0',
          delta: 'Response to message with image attachment',
        }),
        formatChunk({
          type: 'text-end',
          id: '0',
        }),
      ],
    };

    await chat.sendMessage({
      text: 'Message with image attachment',
      files: createFileList(
        new File(['test image content'], 'test.png', {
          type: 'image/png',
        }),
      ),
    });

    assertStrictMatches(
      assert,
      chat.messages,
      imageAttachmentMessages('Message with image attachment'),
    );

    assertStrictMatches(
      assert,
      await server.calls[0]!.requestBodyJson,
      imageAttachmentRequestBody('Message with image attachment'),
    );
  });
});

module('file attachments with empty text content', function (hooks) {
  setupTestServer(hooks, server);
  let chat: Chat;

  hooks.beforeEach(() => {
    chat = new Chat({
      generateId: mockId(),
    });
  });

  test('should handle image file attachment and submission', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({
          type: 'text-start',
          id: '0',
        }),
        formatChunk({
          type: 'text-delta',
          id: '0',
          delta: 'Response to message with image attachment',
        }),
        formatChunk({
          type: 'text-end',
          id: '0',
        }),
      ],
    };

    await chat.sendMessage({
      files: createFileList(
        new File(['test image content'], 'test.png', {
          type: 'image/png',
        }),
      ),
    });

    // (upstream: flushSync(); the tracked state is already current)

    assertStrictMatches(
      assert,
      chat.messages,
      imageAttachmentMessages(undefined),
    );

    assertStrictMatches(
      assert,
      await server.calls[0]!.requestBodyJson,
      imageAttachmentRequestBody(undefined),
    );
  });
});

module('reload', function (hooks) {
  setupTestServer(hooks, server);
  let chat: Chat;

  hooks.beforeEach(() => {
    chat = new Chat({
      generateId: mockId(),
    });
  });

  test('should show streamed response', async function (assert) {
    server.urls['/api/chat'].response = [
      {
        type: 'stream-chunks',
        chunks: [
          formatChunk({ type: 'text-start', id: '0' }),
          formatChunk({
            type: 'text-delta',
            id: '0',
            delta: 'first response',
          }),
          formatChunk({ type: 'text-end', id: '0' }),
        ],
      },
      {
        type: 'stream-chunks',
        chunks: [
          formatChunk({ type: 'text-start', id: '0' }),
          formatChunk({
            type: 'text-delta',
            id: '0',
            delta: 'second response',
          }),
          formatChunk({ type: 'text-end', id: '0' }),
        ],
      },
    ];

    await chat.sendMessage({
      role: 'user',
      parts: [{ text: 'hi', type: 'text' }],
    });

    assertMatches(
      assert,
      chat.messages.at(0),
      objectContaining({
        role: 'user',
      }),
    );

    assertMatches(
      assert,
      chat.messages.at(1),
      objectContaining({
        role: 'assistant',
        parts: [{ text: 'first response', type: 'text', state: 'done' }],
      }),
    );

    // Setup done, call regenerate:
    await chat.regenerate({
      body: { 'request-body-key': 'request-body-value' },
      headers: { 'header-key': 'header-value' },
    });

    assertStrictMatches(assert, await server.calls[1]!.requestBodyJson, {
      id: 'id-2',
      messages: [
        {
          id: 'id-0',
          parts: [
            {
              text: 'hi',
              type: 'text',
            },
          ],
          role: 'user',
        },
      ],
      'request-body-key': 'request-body-value',
      trigger: 'regenerate-message',
    });

    assertStrictMatches(assert, server.calls[1]!.requestHeaders, {
      'content-type': 'application/json',
      'header-key': 'header-value',
    });

    assertMatches(
      assert,
      chat.messages.at(1),
      objectContaining({
        role: 'assistant',
        parts: [{ text: 'second response', type: 'text', state: 'done' }],
      }),
    );
  });
});

module(
  'test sending additional fields during message submission',
  function (hooks) {
    setupTestServer(hooks, server);
    let chat: Chat;

    hooks.beforeEach(() => {
      chat = new Chat({
        generateId: mockId(),
      });
    });

    test('should send metadata with the message', async function (assert) {
      server.urls['/api/chat'].response = {
        type: 'stream-chunks',
        chunks: ['0:"first response"\n'],
      };

      await chat.sendMessage({
        role: 'user',
        metadata: { test: 'example' },
        parts: [{ text: 'hi', type: 'text' }],
      });

      assertMatches(
        assert,
        chat.messages.at(0),
        objectContaining({
          role: 'user',
        }),
      );

      assertStrictMatches(assert, await server.calls[0]!.requestBodyJson, {
        id: 'id-2',
        messages: [
          {
            id: 'id-0',
            metadata: {
              test: 'example',
            },
            parts: [
              {
                text: 'hi',
                type: 'text',
              },
            ],
            role: 'user',
          },
        ],
        trigger: 'submit-message',
      });
    });
  },
);

module('generateId function', function (hooks) {
  setupTestServer(hooks, server);

  test('should use the provided generateId function for both user and assistant messages', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: [
        formatChunk({ type: 'start', messageId: '123' }),
        formatChunk({ type: 'text-start', id: '0' }),
        formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
        formatChunk({ type: 'text-delta', id: '0', delta: ',' }),
        formatChunk({ type: 'text-delta', id: '0', delta: ' world' }),
        formatChunk({ type: 'text-delta', id: '0', delta: '.' }),
        formatChunk({ type: 'text-end', id: '0' }),
      ],
    };

    const chatWithCustomId = new Chat({
      generateId: mockId({ prefix: 'testid' }),
    });

    await chatWithCustomId.sendMessage({
      role: 'user',
      parts: [{ text: 'hi', type: 'text' }],
    });

    assertStrictMatches(assert, chatWithCustomId.messages, [
      {
        id: 'testid-0',
        metadata: undefined,
        parts: [
          {
            text: 'hi',
            type: 'text',
          },
        ],
        role: 'user',
      },
      {
        id: '123',
        metadata: undefined,
        parts: [
          {
            providerMetadata: undefined,
            state: 'done',
            text: 'Hello, world.',
            type: 'text',
          },
        ],
        role: 'assistant',
      },
    ]);
  });
});

module('reactivity', function (hooks) {
  setupTestServer(hooks, server);
  setupRenderingTest(hooks);

  test('should be able to render as a derived', async function (assert) {
    // Svelte: `const chat = $derived(new Chat({})); chat.messages;`. The Ember counterpart of a
    // derived is a getter read during render: the chat is created inside the render transaction.
    // If this isn't handled correctly, Ember's autotracking assertion ("You attempted to update
    // ... but it had already been used previously in the same computation") would throw.
    class ChatAsDerived extends Component {
      get chat() {
        return new Chat({});
      }
    }
    setComponentTemplate(
      precompileTemplate(
        '<p data-test-count>{{this.chat.messages.length}}</p>',
        { strictMode: true },
      ),
      ChatAsDerived,
    );

    await render(
      precompileTemplate('<ChatAsDerived />', {
        strictMode: true,
        scope: () => ({ ChatAsDerived }),
      }),
    );

    assert.dom('[data-test-count]').hasText('0');
  });
});

module('experimental_queue', function (hooks) {
  setupTestServer(hooks, server);

  test('should expose queued messages and send them after the response finishes', async function (assert) {
    const controllers: ReadableStreamDefaultController<UIMessageChunk>[] = [];

    const transport: ChatTransport<UIMessage> = {
      sendMessages: async () =>
        new ReadableStream<UIMessageChunk>({
          start(controller) {
            controllers.push(controller);
          },
        }),
      reconnectToStream: async () => null,
    };

    const chat = new Chat({ transport, experimental_queue: true });
    const text = (message: UIMessage) =>
      message.parts
        .map((part) => (part.type === 'text' ? part.text : ''))
        .join('');

    const sent = chat.sendMessage({ text: 'first' });
    await waitFor(() => check(controllers.length === 1));
    assert.strictEqual(controllers.length, 1);
    await chat.sendMessage({ text: 'second' });

    assertMatches(assert, chat.experimental_queuedMessages.map(text), [
      'second',
    ]);

    controllers[0]!.enqueue({ type: 'start' });
    controllers[0]!.enqueue({ type: 'finish' });
    controllers[0]!.close();
    await waitFor(() => check(controllers.length === 2));
    assert.strictEqual(controllers.length, 2);

    assertMatches(assert, chat.experimental_queuedMessages, []);

    controllers[1]!.enqueue({ type: 'start' });
    controllers[1]!.enqueue({ type: 'finish' });
    controllers[1]!.close();
    await sent;
  });
});

// The three image attachment tests share their expected values (identical inline snapshots
// upstream, except that the empty text content test has no text part).
function imageAttachmentMessages(text: string | undefined) {
  return [
    {
      id: 'id-0',
      metadata: undefined,
      parts: [
        {
          filename: 'test.png',
          mediaType: 'image/png',
          type: 'file',
          url: 'data:image/png;base64,dGVzdCBpbWFnZSBjb250ZW50',
        },
        ...(text === undefined ? [] : [{ text, type: 'text' }]),
      ],
      role: 'user',
    },
    {
      id: 'id-1',
      metadata: undefined,
      parts: [
        {
          providerMetadata: undefined,
          state: 'done',
          text: 'Response to message with image attachment',
          type: 'text',
        },
      ],
      role: 'assistant',
    },
  ];
}

function imageAttachmentRequestBody(text: string | undefined) {
  return {
    id: 'id-2',
    messages: [
      {
        id: 'id-0',
        parts: [
          {
            filename: 'test.png',
            mediaType: 'image/png',
            type: 'file',
            url: 'data:image/png;base64,dGVzdCBpbWFnZSBjb250ZW50',
          },
          ...(text === undefined ? [] : [{ text, type: 'text' }]),
        ],
        role: 'user',
      },
    ],
    trigger: 'submit-message',
  };
}
