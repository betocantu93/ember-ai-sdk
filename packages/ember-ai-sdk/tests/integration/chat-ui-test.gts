// Port of upstream vue/src/chat.vue.ui.test.tsx (vercel/ai f6c4ee45)
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, fillIn, find } from '@ember/test-helpers';
import {
  createTestServer,
  setupTestServer,
  TestResponseController,
} from '../helpers/test-server.ts';
import {
  any,
  assertMatches,
  check,
  matches,
  plain,
  waitFor,
} from '../helpers/expect.ts';
import {
  formatChunk,
  setupTestComponent,
  testId,
  textOf,
  upload,
} from '../helpers/chat-ui-helpers.ts';
import TestChatAppendAttachmentsComponent from './components/test-chat-append-attachments-component.gts';
import TestChatAttachmentsComponent from './components/test-chat-attachments-component.gts';
import TestChatComponent from './components/test-chat-component.gts';
import TestChatInitMessages from './components/test-chat-init-messages.gts';
import TestChatPrepareRequestBodyComponent from './components/test-chat-prepare-request-body-component.gts';
import TestChatReloadComponent from './components/test-chat-reload-component.gts';
import TestChatTextStreamComponent from './components/test-chat-text-stream-component.gts';
import TestChatToolInvocationsComponent from './components/test-chat-tool-invocations-component.gts';
import TestChatUrlAttachmentsComponent from './components/test-chat-url-attachments-component.gts';

const server = createTestServer({
  '/api/chat': {},
});

/** `screen.findByTestId(id)` */
async function findByTestId(id: string): Promise<Element> {
  await waitFor(() => check(find(testId(id)) != null, `${id} not found`));
  return find(testId(id))!;
}

/** `JSON.parse(screen.getByTestId(id).textContent ?? '')` */
function parseTestId(id: string): unknown {
  return JSON.parse(textOf(id) ?? '');
}

/** `expect(actual).toStrictEqual(expected)` inside `waitFor` */
function assertMatchesOrThrow(actual: unknown, expected: unknown): void {
  check(
    matches(actual, expected),
    `${JSON.stringify(plain(actual))} does not match`,
  );
}

/** `expect(screen.getByTestId(id)).toHaveTextContent(text)` (substring match on normalized text) */
function hasTextContent(id: string, text: string): boolean {
  return (textOf(id) ?? '').replace(/\s+/g, ' ').includes(text);
}

module('prepareSubmitMessagesRequest', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatPrepareRequestBodyComponent);

  test('should show streamed response', async function (assert) {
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

    await click(testId('do-append'));

    await waitFor(() => {
      check((textOf('on-options')?.trim() ?? '') !== '');
    });

    const value = parseTestId('on-options');

    assert.dom(testId('message-0')).includesText('User: hi');

    assertMatches(assert, value, {
      id: any(String),
      api: '/api/chat',
      trigger: 'submit-message',
      body: { 'request-body-key': 'request-body-value' },
      headers: { 'request-header-key': 'request-header-value' },
      requestMetadata: { 'request-metadata-key': 'request-metadata-value' },
      messages: [
        {
          role: 'user',
          id: any(String),
          parts: [{ type: 'text', text: 'hi' }],
        },
      ],
    });

    assert.deepEqual(await server.calls[0]!.requestBodyJson, {
      'body-key': 'body-value',
    });
    assert.deepEqual(server.calls[0]!.requestHeaders, {
      'content-type': 'application/json',
      'header-key': 'header-value',
    });

    await findByTestId('message-1');
    await waitFor(() =>
      check(hasTextContent('message-1', 'AI: Hello, world.')),
    );
    assert.dom(testId('message-1')).includesText('AI: Hello, world.');
  });
});

module('data protocol stream', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatComponent);

  test('should show streamed response', async function (assert) {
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

    await click(testId('do-append'));

    await findByTestId('message-0');
    assert.dom(testId('message-0')).includesText('User: hi');

    await findByTestId('message-1');
    await waitFor(() =>
      check(hasTextContent('message-1', 'AI: Hello, world.')),
    );
    assert.dom(testId('message-1')).includesText('AI: Hello, world.');
  });

  test('should show error response', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'error',
      status: 404,
      body: 'Not found',
    };

    await click(testId('do-append'));

    // TODO bug? the user message does not show up
    // await screen.findByTestId('message-0');
    // expect(screen.getByTestId('message-0')).toHaveTextContent('User: hi');

    await findByTestId('error');
    await waitFor(() =>
      check(hasTextContent('error', 'AI_APICallError: Not found')),
    );
    assert.dom(testId('error')).includesText('AI_APICallError: Not found');
  });

  module('status', function () {
    test('should show status', async function (assert) {
      const controller = new TestResponseController();
      server.urls['/api/chat'].response = {
        type: 'controlled-stream',
        controller,
      };

      await click(testId('do-append'));

      await waitFor(() => {
        check(hasTextContent('status', 'submitted'));
      });

      void controller.write(formatChunk({ type: 'text-start', id: '0' }));
      void controller.write(
        formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
      );
      void controller.write(formatChunk({ type: 'text-end', id: '0' }));

      await waitFor(() => {
        check(hasTextContent('status', 'streaming'));
      });

      void controller.close();

      await waitFor(() => {
        check(hasTextContent('status', 'ready'));
      });
      assert.dom(testId('status')).hasText('ready');
    });

    test('should update status when the tab is hidden', async function (assert) {
      const controller = new TestResponseController();
      server.urls['/api/chat'].response = {
        type: 'controlled-stream',
        controller,
      };

      const originalVisibilityState = document.visibilityState;

      try {
        await click(testId('do-append'));
        await waitFor(() => check(hasTextContent('status', 'submitted')));

        void controller.write(formatChunk({ type: 'text-start', id: '0' }));
        void controller.write(
          formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
        );

        await waitFor(() => check(hasTextContent('status', 'streaming')));

        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          get: () => 'hidden',
        });
        document.dispatchEvent(new Event('visibilitychange'));

        void controller.write(
          formatChunk({ type: 'text-delta', id: '0', delta: ' world.' }),
        );
        void controller.write(formatChunk({ type: 'text-end', id: '0' }));
        void controller.close();

        await waitFor(() => check(hasTextContent('status', 'ready')));
        assert.dom(testId('status')).hasText('ready');
      } finally {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          get: () => originalVisibilityState,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      }
    });

    test('should set status to error when there is a server error', async function (assert) {
      server.urls['/api/chat'].response = {
        type: 'error',
        status: 404,
        body: 'Not found',
      };

      await click(testId('do-append'));

      await waitFor(() => {
        check(hasTextContent('status', 'error'));
      });
      assert.dom(testId('status')).hasText('error');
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
        formatChunk({ type: 'finish' }),
      ],
    };

    await click(testId('do-append'));

    await waitFor(() => {
      check(JSON.parse(textOf('on-finish-calls')?.trim() || '[]').length > 0);
    });

    const value = parseTestId('on-finish-calls');

    assertMatches(assert, value, [
      {
        isAbort: false,
        isDisconnect: false,
        isError: false,
        message: {
          id: any(String),
          role: 'assistant',
          parts: [{ text: 'Hello, world.', type: 'text', state: 'done' }],
        },
        messages: [
          {
            id: any(String),
            role: 'user',
            parts: [{ text: 'hi', type: 'text' }],
          },
          {
            id: any(String),
            role: 'assistant',
            parts: [{ text: 'Hello, world.', type: 'text', state: 'done' }],
          },
        ],
      },
    ]);
  });
});

module('text stream', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatTextStreamComponent);

  test('should show streamed response', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: ['Hello', ',', ' world', '.'],
    };

    await click(testId('do-append'));

    await findByTestId('message-0');
    assert.dom(testId('message-0')).includesText('User: hi');

    await findByTestId('message-1');
    await waitFor(() =>
      check(hasTextContent('message-1', 'AI: Hello, world.')),
    );
    assert.dom(testId('message-1')).includesText('AI: Hello, world.');
  });

  test('should invoke onFinish when the stream finishes', async function (assert) {
    server.urls['/api/chat'].response = {
      type: 'stream-chunks',
      chunks: ['Hello', ',', ' world', '.'],
    };

    await click(testId('do-append'));

    await waitFor(() => {
      check(JSON.parse(textOf('on-finish-calls')?.trim() || '[]').length > 0);
    });

    const value = parseTestId('on-finish-calls');

    assertMatches(assert, value, [
      {
        isAbort: false,
        isDisconnect: false,
        isError: false,
        message: {
          id: any(String),
          role: 'assistant',
          parts: [
            { type: 'step-start' },
            { text: 'Hello, world.', type: 'text', state: 'done' },
          ],
        },
        messages: [
          {
            id: any(String),
            role: 'user',
            parts: [{ text: 'hi', type: 'text' }],
          },
          {
            id: any(String),
            role: 'assistant',
            parts: [
              { type: 'step-start' },
              { text: 'Hello, world.', type: 'text', state: 'done' },
            ],
          },
        ],
      },
    ]);
  });
});

module('regenerate', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatReloadComponent);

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

    await click(testId('do-append'));

    await findByTestId('message-0');
    assert.dom(testId('message-0')).includesText('User: hi');

    await findByTestId('message-1');
    // wait for the first response to finish (upstream: userEvent.click awaits enough for it)
    await waitFor(() =>
      check(hasTextContent('message-1', 'AI: first response')),
    );

    // setup done, click reload:
    await click(testId('do-regenerate'));
    await waitFor(() => check(server.calls.length === 2));

    assertMatches(assert, await server.calls[1]!.requestBodyJson, {
      id: any(String),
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

    assert.deepEqual(server.calls[1]!.requestHeaders, {
      'content-type': 'application/json',
      'header-key': 'header-value',
    });

    await findByTestId('message-1');
    await waitFor(() =>
      check(hasTextContent('message-1', 'AI: second response')),
    );
    assert.dom(testId('message-1')).includesText('AI: second response');
  });
});

module('tool invocations', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatToolInvocationsComponent);

  test('should display partial tool call, tool call, and tool result', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/chat'].response = [
      { type: 'controlled-stream', controller },
    ];

    await click(testId('do-append'));

    void controller.write(
      formatChunk({
        type: 'tool-input-start',
        toolCallId: 'tool-call-0',
        toolName: 'test-tool',
      }),
    );

    await waitFor(() => {
      check(
        hasTextContent(
          'message-1',
          '{"type":"tool-test-tool","toolCallId":"tool-call-0","state":"input-streaming"}',
        ),
      );
    });

    void controller.write(
      formatChunk({
        type: 'tool-input-delta',
        toolCallId: 'tool-call-0',
        inputTextDelta: '{"testArg":"t',
      }),
    );

    await waitFor(() => {
      check(
        hasTextContent(
          'message-1',
          '{"type":"tool-test-tool","toolCallId":"tool-call-0","state":"input-streaming","input":{"testArg":"t"},"rawInput":"{\\"testArg\\":\\"t"}',
        ),
      );
    });

    void controller.write(
      formatChunk({
        type: 'tool-input-delta',
        toolCallId: 'tool-call-0',
        inputTextDelta: 'est-value"}}',
      }),
    );

    await waitFor(() => {
      check(
        hasTextContent(
          'message-1',
          '{"type":"tool-test-tool","toolCallId":"tool-call-0","state":"input-streaming","input":{"testArg":"test-value"},"rawInput":"{\\"testArg\\":\\"test-value\\"}}"}',
        ),
      );
    });

    void controller.write(
      formatChunk({
        type: 'tool-input-available',
        toolCallId: 'tool-call-0',
        toolName: 'test-tool',
        input: { testArg: 'test-value' },
      }),
    );

    const inputAvailable = {
      state: 'input-available',
      input: { testArg: 'test-value' },
      toolCallId: 'tool-call-0',
      type: 'tool-test-tool',
    };
    await waitFor(() => {
      assertMatchesOrThrow(parseTestId('message-1'), inputAvailable);
    });
    assertMatches(assert, parseTestId('message-1'), inputAvailable);

    void controller.write(
      formatChunk({
        type: 'tool-output-available',
        toolCallId: 'tool-call-0',
        output: 'test-result',
      }),
    );
    void controller.close();

    const outputAvailable = {
      state: 'output-available',
      input: { testArg: 'test-value' },
      toolCallId: 'tool-call-0',
      type: 'tool-test-tool',
      output: 'test-result',
    };
    await waitFor(() => {
      assertMatchesOrThrow(parseTestId('message-1'), outputAvailable);
    });
    assertMatches(assert, parseTestId('message-1'), outputAvailable);
  });

  test('should display tool call and tool result (when there is no tool call streaming)', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/chat'].response = [
      {
        type: 'controlled-stream',
        controller,
      },
    ];

    await click(testId('do-append'));

    void controller.write(
      formatChunk({
        type: 'tool-input-available',
        toolCallId: 'tool-call-0',
        toolName: 'test-tool',
        input: { testArg: 'test-value' },
      }),
    );

    const inputAvailable = {
      state: 'input-available',
      input: { testArg: 'test-value' },
      toolCallId: 'tool-call-0',
      type: 'tool-test-tool',
    };
    await waitFor(() => {
      assertMatchesOrThrow(parseTestId('message-1'), inputAvailable);
    });
    assertMatches(assert, parseTestId('message-1'), inputAvailable);

    void controller.write(
      formatChunk({
        type: 'tool-output-available',
        toolCallId: 'tool-call-0',
        output: 'test-result',
      }),
    );
    void controller.close();

    await waitFor(() => {
      check(hasTextContent('message-1', 'test-result'));
    });
    assert.dom(testId('message-1')).includesText('test-result');
  });

  test('should update tool call to result when addToolOutput is called', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/chat'].response = [
      {
        type: 'controlled-stream',
        controller,
      },
    ];

    await click(testId('do-append'));

    void controller.write(formatChunk({ type: 'start' }));
    void controller.write(formatChunk({ type: 'start-step' }));
    void controller.write(
      formatChunk({
        type: 'tool-input-available',
        toolCallId: 'tool-call-0',
        toolName: 'test-tool',
        input: { testArg: 'test-value' },
      }),
    );

    await waitFor(() => {
      check(
        hasTextContent(
          'message-1',
          '{"type":"tool-test-tool","toolCallId":"tool-call-0","state":"input-available","input":{"testArg":"test-value"}}',
        ),
      );
    });

    await click(testId('add-result-0'));

    await waitFor(() => {
      check(
        hasTextContent(
          'message-1',
          '{"type":"tool-test-tool","toolCallId":"tool-call-0","state":"output-available","input":{"testArg":"test-value"},"output":"test-result"}',
        ),
      );
    });
    assert
      .dom(testId('message-1'))
      .includesText(
        '{"type":"tool-test-tool","toolCallId":"tool-call-0","state":"output-available","input":{"testArg":"test-value"},"output":"test-result"}',
      );

    void controller.write(formatChunk({ type: 'text-start', id: '0' }));
    void controller.write(
      formatChunk({
        type: 'text-delta',
        id: '0',
        delta: 'more text',
      }),
    );
    void controller.write(formatChunk({ type: 'text-end', id: '0' }));
    void controller.close();
  });
});

module('file attachments with data url', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatAttachmentsComponent);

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
        formatChunk({ type: 'text-end', id: '0' }),
      ],
    };

    const file = new File(['test file content'], 'test.txt', {
      type: 'text/plain',
    });

    await upload(testId('file-input'), file);

    await fillIn(testId('message-input'), 'Message with text attachment');

    await click(testId('submit-button'));

    const expected = [
      {
        id: 'id-0',
        role: 'user',
        parts: [
          {
            type: 'file',
            mediaType: 'text/plain',
            filename: 'test.txt',
            url: 'data:text/plain;base64,dGVzdCBmaWxlIGNvbnRlbnQ=',
          },
          {
            type: 'text',
            text: 'Message with text attachment',
          },
        ],
      },
      {
        id: 'id-1',
        parts: [
          {
            text: 'Response to message with text attachment',
            type: 'text',
            state: 'done',
          },
        ],
        role: 'assistant',
      },
    ];
    await waitFor(() =>
      assertMatchesOrThrow(parseTestId('messages'), expected),
    );
    assertMatches(assert, parseTestId('messages'), expected);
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
        formatChunk({ type: 'text-end', id: '0' }),
      ],
    };

    const file = new File(['test image content'], 'test.png', {
      type: 'image/png',
    });

    await upload(testId('file-input'), file);

    await fillIn(testId('message-input'), 'Message with image attachment');

    await click(testId('submit-button'));

    const expected = [
      {
        role: 'user',
        id: 'id-0',
        parts: [
          {
            type: 'file',
            mediaType: 'image/png',
            filename: 'test.png',
            url: 'data:image/png;base64,dGVzdCBpbWFnZSBjb250ZW50',
          },
          {
            type: 'text',
            text: 'Message with image attachment',
          },
        ],
      },
      {
        role: 'assistant',
        id: 'id-1',
        parts: [
          {
            type: 'text',
            text: 'Response to message with image attachment',
            state: 'done',
          },
        ],
      },
    ];
    await waitFor(() =>
      assertMatchesOrThrow(parseTestId('messages'), expected),
    );
    assertMatches(assert, parseTestId('messages'), expected);
  });
});

module('file attachments with url', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatUrlAttachmentsComponent);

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
        formatChunk({ type: 'text-end', id: '0' }),
      ],
    };

    await fillIn(testId('message-input'), 'Message with image attachment');

    await click(testId('submit-button'));

    const expected = [
      {
        role: 'user',
        id: 'id-0',
        parts: [
          {
            type: 'file',
            mediaType: 'image/png',
            url: 'https://example.com/image.png',
          },
          {
            type: 'text',
            text: 'Message with image attachment',
          },
        ],
      },
      {
        role: 'assistant',
        id: 'id-1',
        parts: [
          {
            type: 'text',
            text: 'Response to message with image attachment',
            state: 'done',
          },
        ],
      },
    ];
    await waitFor(() =>
      assertMatchesOrThrow(parseTestId('messages'), expected),
    );
    assertMatches(assert, parseTestId('messages'), expected);
  });
});

module('attachments with empty submit', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatAttachmentsComponent);

  test('should handle image file attachment and empty submission', async function (assert) {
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
          delta: 'Response to empty message with attachment',
        }),
        formatChunk({ type: 'text-end', id: '0' }),
      ],
    };

    const file = new File(['test image content'], 'test.png', {
      type: 'image/png',
    });

    await upload(testId('file-input'), file);

    await click(testId('submit-button'));

    const expected = [
      {
        id: 'id-0',
        role: 'user',
        parts: [
          {
            type: 'file',
            mediaType: 'image/png',
            filename: 'test.png',
            url: 'data:image/png;base64,dGVzdCBpbWFnZSBjb250ZW50',
          },
          {
            type: 'text',
            text: '',
          },
        ],
      },
      {
        id: 'id-1',
        role: 'assistant',
        parts: [
          {
            type: 'text',
            text: 'Response to empty message with attachment',
            state: 'done',
          },
        ],
      },
    ];
    await waitFor(() =>
      assertMatchesOrThrow(parseTestId('messages'), expected),
    );
    assertMatches(assert, parseTestId('messages'), expected);
  });
});

module('should append message with attachments', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatAppendAttachmentsComponent);

  test('should handle image file attachment with append', async function (assert) {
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
        formatChunk({ type: 'text-end', id: '0' }),
      ],
    };

    await click(testId('do-append'));

    const expected = [
      {
        id: 'id-0',
        parts: [
          {
            mediaType: 'image/png',
            type: 'file',
            url: 'https://example.com/image.png',
          },
          {
            text: 'Message with image attachment',
            type: 'text',
          },
        ],
        role: 'user',
      },
      {
        id: 'id-1',
        parts: [
          {
            text: 'Response to message with image attachment',
            type: 'text',
            state: 'done',
          },
        ],
        role: 'assistant',
      },
    ];
    await waitFor(() =>
      assertMatchesOrThrow(parseTestId('messages'), expected),
    );
    assertMatches(assert, parseTestId('messages'), expected);
  });
});

module('init messages', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  setupTestComponent(hooks, TestChatInitMessages);

  test('should show streamed response', async function (assert) {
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

    await click(testId('do-append'));

    await findByTestId('message-2');
    assert.dom(testId('message-2')).includesText('User: Hi.');

    await findByTestId('message-3');
    await waitFor(() =>
      check(hasTextContent('message-3', 'AI: Hello, world.')),
    );
    assert.dom(testId('message-3')).includesText('AI: Hello, world.');
  });
});
