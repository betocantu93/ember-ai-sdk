// Port of @ai-sdk/svelte src/completion.svelte.test.ts (vercel/ai f6c4ee45).
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render } from '@ember/test-helpers';
import Component from '@glimmer/component';
import type Owner from '@ember/owner';
import { Completion, useCompletion } from '#src/index.ts';
import {
  createTestServer,
  setupTestServer,
  TestResponseController,
} from '../helpers/test-server.ts';
import { fn, waitFor, check } from '../helpers/expect.ts';
import { formatChunk } from '../helpers/completion-object-helpers.ts';

const server = createTestServer({
  '/api/completion': {},
});

/**
 * tests/completion-synchronization.svelte: Svelte creates two `Completion`s with the same id
 * under one `createAIContext()`. Here two components each call `useCompletion(this, { id })`;
 * they share state through their owner.
 */
interface CompletionSyncSignature {
  Args: { id?: string; register: (completion: Completion) => void };
}
class CompletionSynchronization extends Component<CompletionSyncSignature> {
  completion: Completion;
  constructor(owner: Owner, args: CompletionSyncSignature['Args']) {
    super(owner, args);
    this.completion = useCompletion(this, { id: args.id });
    args.register(this.completion);
  }
  // like the Svelte component, it renders nothing
  <template></template>
}

async function renderSynchronization(id: string) {
  const completions: Completion[] = [];
  const register = (completion: Completion) => completions.push(completion);
  await render(
    <template>
      <CompletionSynchronization @id={{id}} @register={{register}} />
      <CompletionSynchronization @id={{id}} @register={{register}} />
    </template>,
  );
  const [completion1, completion2] = completions as [Completion, Completion];
  return { completion1, completion2 };
}

module('Completion', function (hooks) {
  setupTestServer(hooks, server);

  test('should render a data stream', async function (assert) {
    server.urls['/api/completion'].response = {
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

    const completion = new Completion();
    await completion.complete('hi');
    assert.strictEqual(completion.completion, 'Hello, world.');
  });

  test('should render a text stream', async function (assert) {
    server.urls['/api/completion'].response = {
      type: 'stream-chunks',
      chunks: ['Hello', ',', ' world', '.'],
    };

    const completion = new Completion({ streamProtocol: 'text' });
    await completion.complete('hi');
    assert.strictEqual(completion.completion, 'Hello, world.');
  });

  test('should send custom headers', async function (assert) {
    server.urls['/api/completion'].response = {
      type: 'stream-chunks',
      chunks: [],
    };

    const completion = new Completion({
      headers: {
        Authorization: 'Bearer TEST_TOKEN',
        'X-Custom-Header': 'CustomValue',
      },
    });
    await completion.complete('hi');
    assert.deepEqual(server.calls[0]!.requestHeaders, {
      'content-type': 'application/json',
      authorization: 'Bearer TEST_TOKEN',
      'x-custom-header': 'CustomValue',
    });
  });

  test('should send custom headers from a Headers instance', async function (assert) {
    server.urls['/api/completion'].response = {
      type: 'stream-chunks',
      chunks: [],
    };

    const completion = new Completion({
      headers: new Headers({
        Authorization: 'Bearer TEST_TOKEN',
        'X-Custom-Header': 'CustomValue',
      }),
    });
    await completion.complete('hi');
    assert.deepEqual(server.calls[0]!.requestHeaders, {
      'content-type': 'application/json',
      authorization: 'Bearer TEST_TOKEN',
      'x-custom-header': 'CustomValue',
    });
  });

  test('should override hook headers with per-request headers', async function (assert) {
    server.urls['/api/completion'].response = {
      type: 'stream-chunks',
      chunks: [],
    };

    const completion = new Completion({
      headers: new Headers({
        'X-Custom-Header': 'HookValue',
        'X-Keep-Header': 'KeepValue',
      }),
    });
    await completion.complete('hi', {
      headers: new Headers({
        'X-Custom-Header': 'RequestValue',
      }),
    });
    assert.deepEqual(server.calls[0]!.requestHeaders, {
      'content-type': 'application/json',
      'x-custom-header': 'RequestValue',
      'x-keep-header': 'KeepValue',
    });
  });

  test('should call `onFinish` callback', async function (assert) {
    server.urls['/api/completion'].response = {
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

    const onFinish = fn();
    const completion = new Completion({ onFinish });
    await completion.complete('hi');
    assert.deepEqual(onFinish.mock.calls, [['hi', 'Hello, world.']]);
  });

  test('should show loading state', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/completion'].response = {
      type: 'controlled-stream',
      controller,
    };

    const completion = new Completion();
    const completionOperation = completion.complete('hi');
    void controller.write('0:"Hello"\n');
    await waitFor(() => check(completion.loading === true));
    void controller.close();
    await completionOperation;
    assert.false(completion.loading);
  });

  test('should reset loading state on error', async function (assert) {
    server.urls['/api/completion'].response = {
      type: 'error',
      status: 404,
      body: 'Not found',
    };

    const completion = new Completion();
    await completion.complete('hi');
    assert.true(completion.error instanceof Error);
    assert.false(completion.loading);
  });

  test('should reset error state on subsequent completion', async function (assert) {
    server.urls['/api/completion'].response = [
      {
        type: 'error',
        status: 404,
        body: 'Not found',
      },
      {
        type: 'stream-chunks',
        chunks: [
          formatChunk({ type: 'text-start', id: '0' }),
          formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
          formatChunk({ type: 'text-delta', id: '0', delta: ',' }),
          formatChunk({ type: 'text-delta', id: '0', delta: ' world' }),
          formatChunk({ type: 'text-delta', id: '0', delta: '.' }),
          formatChunk({ type: 'text-end', id: '0' }),
        ],
      },
    ];

    const completion = new Completion();
    await completion.complete('hi');
    assert.true(completion.error instanceof Error);
    assert.false(completion.loading);
    await completion.complete('hi');
    assert.strictEqual(completion.error, undefined);
    assert.strictEqual(completion.completion, 'Hello, world.');
  });
});

module('synchronization', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);

  test('correctly synchronizes content between hook instances', async function (assert) {
    server.urls['/api/completion'].response = {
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

    const { completion1, completion2 } = await renderSynchronization(
      crypto.randomUUID(),
    );

    await completion1.complete('hi');

    assert.strictEqual(completion1.completion, 'Hello, world.');
    assert.strictEqual(completion2.completion, 'Hello, world.');
  });

  test('correctly synchronizes loading and error state between hook instances', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/completion'].response = {
      type: 'controlled-stream',
      controller,
    };

    const { completion1, completion2 } = await renderSynchronization(
      crypto.randomUUID(),
    );

    const completionOperation = completion1.complete('hi');

    await waitFor(() => {
      check(completion1.loading === true, 'completion1.loading');
      check(completion2.loading === true, 'completion2.loading');
    });

    void controller.write(formatChunk({ type: 'text-start', id: '0' }));
    void controller.write(
      formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
    );
    void controller.write(formatChunk({ type: 'text-end', id: '0' }));
    await waitFor(() => {
      check(completion1.completion === 'Hello', 'completion1.completion');
      check(completion2.completion === 'Hello', 'completion2.completion');
    });

    void controller.error(new Error('Failed to be cool enough'));
    await completionOperation;

    assert.false(completion1.loading);
    assert.false(completion2.loading);
    assert.true(completion1.error instanceof Error);
    assert.strictEqual(completion1.error?.message, 'Failed to be cool enough');
    assert.true(completion2.error instanceof Error);
    assert.strictEqual(completion2.error?.message, 'Failed to be cool enough');
  });
});
