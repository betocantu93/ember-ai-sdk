// Port of upstream vue/src/use-chat.ui.test.ts (vercel/ai f6c4ee45)
//
// Vue -> Ember mapping:
// - `effectScope()` + `scope.run(() => useChat(init))` -> `useChat(scope, init)` with a plain object
//   as the parent; `scope.stop()` -> `destroy(scope)`.
// - `useChat(() => init)` (recreated when the getter's reactive reads change) -> `useReactiveChat`
//   (tests/helpers/chat-ui-helpers.ts): a `@cached` getter that creates a new `Chat` when a tracked
//   value read by `init` changes.
// - `chat.messages.value` / `chat.status.value` -> `chat.messages` / `chat.status`.
// - `vi.useFakeTimers()` -> `useFakeTimers()` (chat-ui-helpers.ts).
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, clearRender, render, settled } from '@ember/test-helpers';
import { destroy } from '@ember/destroyable';
import type Owner from '@ember/owner';
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { mockId } from '@ai-sdk/provider-utils/test';
import type { ChatTransport, UIMessage, UIMessageChunk } from 'ai';
import { useChat, type Chat } from '#src/index.ts';
import { createTestServer, setupTestServer } from '../helpers/test-server.ts';
import { check, fn, plain, waitFor } from '../helpers/expect.ts';
import {
  at,
  errorText,
  formatChunk,
  getText,
  setupTestComponent,
  stringify,
  testId,
  textOf,
  useFakeTimers,
  useReactiveChat,
  waitForCondition,
  type FakeClock,
} from '../helpers/chat-ui-helpers.ts';

const server = createTestServer({
  '/api/chat': {},
});

function createControlledTransport() {
  let controller!: ReadableStreamDefaultController<UIMessageChunk>;
  const stream = new ReadableStream<UIMessageChunk>({
    start(streamController) {
      controller = streamController;
    },
  });

  return {
    controller,
    transport: {
      sendMessages: async () => stream,
      reconnectToStream: async () => null,
    } satisfies ChatTransport<UIMessage>,
  };
}

function createIdleTransport(close: () => void): ChatTransport<UIMessage> {
  return {
    close,
    sendMessages: async () => new ReadableStream<UIMessageChunk>(),
    reconnectToStream: async () => null,
  };
}

/**
 * `controller.close()` for a stream whose chat was disposed. Ember disposes the whole `Chat`
 * (`chat.dispose()`, which stops the request and cancels the stream) where Vue only disposes the
 * chat state, so the stream may already be errored here.
 */
function closeDisposed(
  controller: ReadableStreamDefaultController<UIMessageChunk>,
) {
  try {
    controller.close();
  } catch {
    // already cancelled by chat.stop()
  }
}

/** `nextTick()` */
const nextTick = () => Promise.resolve();

class MessageText extends Component<{ Args: { message: UIMessage } }> {
  <template>
    <span data-testid="message-{{@message.id}}">{{getText @message}}</span>
  </template>
}

class PartText extends Component<{
  Args: { part: UIMessage['parts'][number]; testId: string };
}> {
  get text() {
    return this.args.part.type === 'text' ? this.args.part.text : '';
  }

  <template>
    <span data-testid={{@testId}}>{{this.text}}</span>
  </template>
}

class MessageWithPartChild extends Component<{ Args: { message: UIMessage } }> {
  <template>
    <div>
      <MessageText @message={{@message}} />
      {{#let (at @message.parts 0) as |part|}}
        {{#if part}}
          <PartText @part={{part}} @testId="part-{{@message.id}}" />
        {{/if}}
      {{/let}}
    </div>
  </template>
}

module('useChat', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);

  module('transport lifecycle', function () {
    test('does not close a caller-owned transport shared by multiple scopes', async function (assert) {
      const close = fn();
      const transport = createIdleTransport(close);
      const firstScope = {};
      const secondScope = {};

      useChat(firstScope, { transport });
      useChat(secondScope, { transport });

      destroy(firstScope);
      destroy(secondScope);
      // destructors run in the runloop; let them (and the async dispose) finish
      await settled();
      assert.strictEqual(close.mock.calls.length, 0, 'close was not called');
    });
  });

  module('initial messages', function (hooks) {
    class InitialMessages extends Component {
      chat = useChat(this, {
        messages: [
          {
            id: 'id-0',
            role: 'user',
            parts: [{ type: 'text', text: 'hi' }],
          },
        ],
      });

      <template>
        <div data-testid="messages">{{stringify this.chat.messages}}</div>
      </template>
    }
    setupTestComponent(hooks, InitialMessages);

    test('seeds messages from init', function (assert) {
      assert.deepEqual(JSON.parse(textOf('messages') ?? ''), [
        { id: 'id-0', role: 'user', parts: [{ type: 'text', text: 'hi' }] },
      ]);
    });
  });

  module('data protocol stream', function (hooks) {
    class DataProtocolStream extends Component {
      chat = useChat(this, {
        generateId: mockId(),
      });

      send = () => this.chat.sendMessage({ text: 'hi' });

      <template>
        <div>
          <div data-testid="status">{{this.chat.status}}</div>
          {{#if this.chat.error}}
            <div data-testid="error">{{errorText this.chat.error}}</div>
          {{/if}}
          <div data-testid="messages">{{stringify this.chat.messages}}</div>
          <button
            type="button"
            data-testid="do-send"
            {{on "click" this.send}}
          ></button>
        </div>
      </template>
    }
    setupTestComponent(hooks, DataProtocolStream);

    test('streams an assistant response and ends in ready status', async function (assert) {
      server.urls['/api/chat'].response = {
        type: 'stream-chunks',
        chunks: [
          formatChunk({ type: 'text-start', id: '0' }),
          formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
          formatChunk({ type: 'text-delta', id: '0', delta: ', world.' }),
          formatChunk({ type: 'text-end', id: '0' }),
        ],
      };

      await click(testId('do-send'));

      const expected = [
        {
          id: 'id-0',
          role: 'user',
          parts: [{ type: 'text', text: 'hi' }],
        },
        {
          id: 'id-1',
          role: 'assistant',
          parts: [{ type: 'text', text: 'Hello, world.', state: 'done' }],
        },
      ];
      await waitFor(() => {
        check(
          JSON.stringify(JSON.parse(textOf('messages') ?? '')) ===
            JSON.stringify(expected),
        );
      });
      assert.deepEqual(JSON.parse(textOf('messages') ?? ''), expected);
      assert.strictEqual(textOf('status'), 'ready');
    });

    test('surfaces server errors and sets status to error', async function (assert) {
      server.urls['/api/chat'].response = {
        type: 'error',
        status: 404,
        body: 'Not found',
      };

      await click(testId('do-send'));

      await waitFor(() => check(textOf('error') != null));
      assert.strictEqual(textOf('error'), 'AI_APICallError: Not found');
      assert.strictEqual(textOf('status'), 'error');
    });
  });

  module('reactive init', function (hooks) {
    class ReactiveInit extends Component {
      @tracked which: 'a' | 'b' = 'a';

      reactive = useReactiveChat(this, () => ({
        id: this.which,
        messages:
          this.which === 'a'
            ? [
                {
                  id: 'm-1',
                  role: 'user' as const,
                  parts: [{ type: 'text' as const, text: 'first' }],
                },
              ]
            : [],
      }));

      get chat() {
        return this.reactive.chat;
      }

      swap = () => (this.which = 'b');

      <template>
        <div>
          <div data-testid="id">{{this.chat.id}}</div>
          <div data-testid="message-count">{{this.chat.messages.length}}</div>
          <button
            type="button"
            data-testid="swap"
            {{on "click" this.swap}}
          ></button>
        </div>
      </template>
    }
    setupTestComponent(hooks, ReactiveInit);

    test('recreates the chat and resets messages when init changes', async function (assert) {
      assert.strictEqual(textOf('id'), 'a');
      assert.strictEqual(textOf('message-count'), '1');

      await click(testId('swap'));

      await waitFor(() => {
        check(textOf('id') === 'b');
      });
      assert.strictEqual(textOf('id'), 'b');
      assert.strictEqual(textOf('message-count'), '0');
    });
  });

  module('clearError', function (hooks) {
    class ClearError extends Component {
      chat = useChat(this);

      send = () => this.chat.sendMessage({ text: 'hi' });
      clear = () => this.chat.clearError();

      <template>
        <div>
          {{#if this.chat.error}}
            <div data-testid="error">{{errorText this.chat.error}}</div>
          {{/if}}
          <button
            type="button"
            data-testid="do-send"
            {{on "click" this.send}}
          ></button>
          <button
            type="button"
            data-testid="do-clear"
            {{on "click" this.clear}}
          ></button>
        </div>
      </template>
    }
    setupTestComponent(hooks, ClearError);

    test('removes the error after clearError is called', async function (assert) {
      server.urls['/api/chat'].response = {
        type: 'error',
        status: 500,
        body: 'boom',
      };

      await click(testId('do-send'));
      await waitFor(() => check(textOf('error') != null));

      await click(testId('do-clear'));

      await waitFor(() => {
        check(textOf('error') == null);
      });
      assert.strictEqual(textOf('error'), undefined);
    });
  });

  module('throttle', function (hooks) {
    let clock: FakeClock;

    hooks.beforeEach(() => {
      clock = useFakeTimers();
    });

    hooks.afterEach(() => {
      clock.uninstall();
    });

    test('publishes leading and trailing snapshots while callbacks remain immediate', async function (assert) {
      const { controller, transport } = createControlledTransport();
      const onData = fn();
      const onToolCall = fn();
      const onFinish = fn();
      const scope = {};
      const chat = useChat(scope, {
        generateId: mockId(),
        onData,
        onFinish,
        onToolCall,
        throttle: 50,
        transport,
      });

      const request = chat.sendMessage({ text: 'hi' });
      await waitForCondition(() => chat.status === 'submitted');

      assert.strictEqual(chat.messages.length, 1);
      assert.strictEqual(getText(chat.messages[0]), 'hi');

      controller.enqueue({ type: 'text-start', id: '0' });
      controller.enqueue({ type: 'text-delta', id: '0', delta: 'Hel' });
      controller.enqueue({
        type: 'tool-input-available',
        toolCallId: 'tool-call-1',
        toolName: 'weather',
        input: { city: 'London' },
      });
      controller.enqueue({
        type: 'data-notification',
        data: { message: 'processing' },
        transient: true,
      });

      await waitForCondition(
        () =>
          onData.mock.calls.length === 1 && onToolCall.mock.calls.length === 1,
      );

      // The stream and callbacks have progressed, but the assistant snapshot
      // is still waiting for the throttle interval.
      assert.strictEqual(chat.status, 'streaming');
      assert.strictEqual(chat.messages.length, 1);

      await clock.advanceTimersByTimeAsync(50);
      await waitForCondition(() => chat.messages.length === 2);
      assert.strictEqual(getText(chat.messages[1]), 'Hel');

      const publishedMessages = chat.messages;
      controller.enqueue({ type: 'text-delta', id: '0', delta: 'lo' });
      controller.enqueue({
        type: 'data-notification',
        data: { message: 'still processing' },
        transient: true,
      });
      await waitForCondition(() => onData.mock.calls.length === 2);

      // Published parts are snapshots, so unrelated reactive reads cannot
      // expose the live message before the next publication.
      assert.strictEqual(chat.messages, publishedMessages);
      assert.strictEqual(getText(chat.messages[1]), 'Hel');

      controller.close();
      await request;

      // Completion flushes the trailing snapshot instead of waiting for the
      // next interval.
      assert.strictEqual(chat.status, 'ready');
      assert.strictEqual(getText(chat.messages[1]), 'Hello');
      assert.strictEqual(onFinish.mock.calls.length, 1);
      destroy(scope);
    });

    for (const throttle of [undefined, 0]) {
      test(`does not throttle message publications when throttle is ${throttle}`, async function (assert) {
        const { controller, transport } = createControlledTransport();
        const scope = {};
        const chat = useChat(scope, {
          generateId: mockId(),
          throttle,
          transport,
        });

        const request = chat.sendMessage({ text: 'hi' });
        await waitForCondition(() => chat.status === 'submitted');

        controller.enqueue({ type: 'text-start', id: '0' });
        controller.enqueue({ type: 'text-delta', id: '0', delta: 'Hello' });
        await waitForCondition(() => getText(chat.messages[1]) === 'Hello');
        assert.strictEqual(getText(chat.messages[1]), 'Hello');

        controller.close();
        await request;
        destroy(scope);
      });
    }

    for (const throttle of [undefined, 0]) {
      test(`updates child message and part props when throttle is ${throttle}`, async function (assert) {
        const { controller, transport } = createControlledTransport();
        let chat!: Chat;

        class Host extends Component {
          chat = useChat<UIMessage>(this, {
            generateId: mockId(),
            throttle,
            transport,
          });

          constructor(owner: Owner, args: object) {
            super(owner, args);
            chat = this.chat;
          }

          <template>
            {{#let (at this.chat.messages 1) as |assistantMessage|}}
              {{#if assistantMessage}}
                <MessageWithPartChild @message={{assistantMessage}} />
              {{/if}}
            {{/let}}
          </template>
        }

        await render(<template><Host /></template>);

        const request = chat.sendMessage({ text: 'hi' });
        await waitForCondition(() => chat.status === 'submitted');

        controller.enqueue({ type: 'text-start', id: '0' });
        controller.enqueue({ type: 'text-delta', id: '0', delta: 'Hel' });
        await waitForCondition(
          () =>
            textOf('message-id-1') === 'Hel' && textOf('part-id-1') === 'Hel',
        );

        controller.enqueue({ type: 'text-delta', id: '0', delta: 'lo' });
        await waitForCondition(
          () =>
            textOf('message-id-1') === 'Hello' &&
            textOf('part-id-1') === 'Hello',
        );
        assert.dom(testId('message-id-1')).hasText('Hello');
        assert.dom(testId('part-id-1')).hasText('Hello');

        controller.close();
        await request;
        await clearRender();
      });
    }

    test('preserves unchanged historical child identities across throttled publications', async function (assert) {
      const { controller, transport } = createControlledTransport();
      const renderCounts = new Map<string, number>();
      let chat!: Chat;

      // runs again only when the `@message` it is given changes (a Vue re-render)
      const countRender = (message: UIMessage) => {
        renderCounts.set(message.id, (renderCounts.get(message.id) ?? 0) + 1);
      };

      class RenderCountingMessage extends Component<{
        Args: { message: UIMessage };
      }> {
        <template>
          {{countRender @message}}
          <MessageWithPartChild @message={{@message}} />
        </template>
      }

      class Host extends Component {
        chat = useChat<UIMessage>(this, {
          generateId: mockId(),
          messages: [
            {
              id: 'history-1',
              role: 'user',
              parts: [{ type: 'text', text: 'first' }],
            },
            {
              id: 'history-2',
              role: 'assistant',
              parts: [{ type: 'text', text: 'second' }],
            },
          ],
          throttle: 50,
          transport,
        });

        constructor(owner: Owner, args: object) {
          super(owner, args);
          chat = this.chat;
        }

        <template>
          <div>
            {{#each this.chat.messages key="id" as |message|}}
              <RenderCountingMessage @message={{message}} />
            {{/each}}
          </div>
        </template>
      }

      await render(<template><Host /></template>);

      assert.strictEqual(renderCounts.get('history-1'), 1);
      assert.strictEqual(renderCounts.get('history-2'), 1);

      const request = chat.sendMessage({ text: 'hi' });
      await waitForCondition(() => chat.status === 'submitted');
      await nextTick();

      assert.strictEqual(renderCounts.get('history-1'), 1);
      assert.strictEqual(renderCounts.get('history-2'), 1);

      controller.enqueue({ type: 'text-start', id: '0' });
      controller.enqueue({ type: 'text-delta', id: '0', delta: 'Hel' });
      await waitForCondition(() => chat.status === 'streaming');
      await clock.advanceTimersByTimeAsync(50);
      await waitForCondition(
        () => textOf('message-id-1') === 'Hel' && textOf('part-id-1') === 'Hel',
      );

      assert.strictEqual(renderCounts.get('history-1'), 1);
      assert.strictEqual(renderCounts.get('history-2'), 1);

      controller.enqueue({ type: 'text-delta', id: '0', delta: 'lo' });
      await clock.advanceTimersByTimeAsync(50);
      await waitForCondition(
        () =>
          textOf('message-id-1') === 'Hello' && textOf('part-id-1') === 'Hello',
      );

      assert.strictEqual(renderCounts.get('history-1'), 1);
      assert.strictEqual(renderCounts.get('history-2'), 1);

      controller.close();
      await request;
      await clearRender();
    });

    test('flushes the latest snapshot before error status is observable', async function (assert) {
      const { controller, transport } = createControlledTransport();
      const scope = {};
      const chat = useChat(scope, {
        generateId: mockId(),
        throttle: 50,
        transport,
      });

      const request = chat.sendMessage({ text: 'hi' });
      await waitForCondition(() => chat.status === 'submitted');

      controller.enqueue({ type: 'text-start', id: '0' });
      controller.enqueue({ type: 'text-delta', id: '0', delta: 'Hello' });
      controller.enqueue({ type: 'error', errorText: 'stream failed' });
      controller.close();
      await request;

      assert.strictEqual(chat.status, 'error');
      assert.strictEqual(chat.error?.message, 'stream failed');
      assert.strictEqual(getText(chat.messages[1]), 'Hello');
      destroy(scope);
    });

    test('flushes the latest snapshot when an aborted request becomes ready', async function (assert) {
      const { controller, transport } = createControlledTransport();
      const onData = fn();
      const scope = {};
      const chat = useChat(scope, {
        generateId: mockId(),
        onData,
        throttle: 50,
        transport,
      });

      const request = chat.sendMessage({ text: 'hi' });
      await waitForCondition(() => chat.status === 'submitted');

      controller.enqueue({ type: 'text-start', id: '0' });
      controller.enqueue({ type: 'text-delta', id: '0', delta: 'Hello' });
      controller.enqueue({
        type: 'data-notification',
        data: { message: 'processed' },
        transient: true,
      });
      await waitForCondition(() => onData.mock.calls.length === 1);
      assert.strictEqual(chat.messages.length, 1);

      await chat.stop();
      await request;

      assert.strictEqual(chat.status, 'ready');
      assert.strictEqual(getText(chat.messages[1]), 'Hello');
      destroy(scope);
    });

    test('cancels pending publications when the reactive chat is replaced', async function (assert) {
      const { controller, transport } = createControlledTransport();
      class Ref {
        @tracked value = 'first-chat';
      }
      const id = new Ref();
      const scope = {};
      const reactive = useReactiveChat(scope, () => ({
        generateId: mockId(),
        id: id.value,
        throttle: 50,
        transport,
      }));

      const request = reactive.chat.sendMessage({ text: 'hi' });
      await waitForCondition(() => reactive.chat.status === 'submitted');
      controller.enqueue({ type: 'text-start', id: '0' });
      controller.enqueue({ type: 'text-delta', id: '0', delta: 'Hello' });
      await waitForCondition(() => reactive.chat.status === 'streaming');

      id.value = 'second-chat';
      await nextTick();
      assert.strictEqual(reactive.chat.id, 'second-chat');
      assert.deepEqual(plain(reactive.chat.messages), []);

      await clock.advanceTimersByTimeAsync(50);
      assert.deepEqual(plain(reactive.chat.messages), []);

      closeDisposed(controller);
      await request;
      assert.strictEqual(reactive.chat.status, 'ready');
      destroy(scope);
    });

    test('cancels pending publications when the composable scope is disposed', async function (assert) {
      const { controller, transport } = createControlledTransport();
      const scope = {};
      const chat = useChat(scope, {
        generateId: mockId(),
        throttle: 50,
        transport,
      });

      const request = chat.sendMessage({ text: 'hi' });
      await waitForCondition(() => chat.status === 'submitted');
      controller.enqueue({ type: 'text-start', id: '0' });
      controller.enqueue({ type: 'text-delta', id: '0', delta: 'Hello' });
      await waitForCondition(() => chat.status === 'streaming');

      destroy(scope);
      await clock.advanceTimersByTimeAsync(50);
      assert.strictEqual(chat.messages.length, 1);

      closeDisposed(controller);
      await request;
      assert.strictEqual(chat.messages.length, 1);
    });
  });
});

module('experimental_queue', function () {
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
    const scope = {};
    const helpers = useChat(scope, { transport, experimental_queue: true });
    const chat = helpers;
    const text = (message: UIMessage) =>
      message.parts
        .map((part) => (part.type === 'text' ? part.text : ''))
        .join('');

    const sent = chat.sendMessage({ text: 'first' });
    await waitFor(() => check(controllers.length === 1));
    await chat.sendMessage({ text: 'second' });

    assert.deepEqual(helpers.experimental_queuedMessages.map(text), ['second']);

    controllers[0]!.enqueue({ type: 'start' });
    controllers[0]!.enqueue({ type: 'finish' });
    controllers[0]!.close();
    await waitFor(() => check(controllers.length === 2));

    assert.deepEqual(plain(helpers.experimental_queuedMessages), []);

    controllers[1]!.enqueue({ type: 'start' });
    controllers[1]!.enqueue({ type: 'finish' });
    controllers[1]!.close();
    await sent;
    destroy(scope);
  });
});
