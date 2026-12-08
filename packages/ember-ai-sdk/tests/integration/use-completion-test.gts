// Port of @ai-sdk/vue src/use-completion.ui.test.ts (vercel/ai f6c4ee45), with
// TestCompletionComponent.vue and TestCompletionTextStreamComponent.vue as template-tag components.
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, fillIn, triggerEvent, find } from '@ember/test-helpers';
import { on } from '@ember/modifier';
import Component from '@glimmer/component';
import { useCompletion } from '#src/index.ts';
import {
  createTestServer,
  setupTestServer,
  TestResponseController,
} from '../helpers/test-server.ts';
import { waitFor, check } from '../helpers/expect.ts';
import {
  effectScope,
  formatChunk,
  str,
} from '../helpers/completion-object-helpers.ts';

const server = createTestServer({
  '/api/completion': {},
});

/** TestCompletionComponent.vue */
class TestCompletionComponent extends Component {
  completion = useCompletion(this);

  <template>
    <div>
      <div data-testid="loading">{{str this.completion.loading}}</div>
      <div data-testid="error">{{str this.completion.error}}</div>
      <div data-testid="completion">{{this.completion.completion}}</div>

      <form {{on "submit" this.completion.handleSubmit}}>
        <input
          data-testid="input"
          value={{this.completion.input}}
          {{on "input" this.completion.handleInputChange}}
        />
      </form>
    </div>
  </template>
}

/** TestCompletionTextStreamComponent.vue */
class TestCompletionTextStreamComponent extends Component {
  completion = useCompletion(this, {
    streamProtocol: 'text',
  });

  <template>
    <div>
      <div data-testid="loading">{{str this.completion.loading}}</div>
      <div data-testid="error">{{str this.completion.error}}</div>
      <div data-testid="completion">{{this.completion.completion}}</div>

      <form {{on "submit" this.completion.handleSubmit}}>
        <input
          data-testid="input"
          value={{this.completion.input}}
          {{on "input" this.completion.handleInputChange}}
        />
      </form>
    </div>
  </template>
}

/** `userEvent.type(screen.getByTestId('input'), 'hi{enter}')` */
async function typeAndEnter(text: string) {
  await fillIn('[data-testid="input"]', text);
  await triggerEvent('form', 'submit');
}

/** `waitFor(() => expect(screen.getByTestId(id)).toHaveTextContent(text))` */
async function waitForText(testId: string, text: string) {
  await waitFor(() =>
    check(
      find(`[data-testid="${testId}"]`)?.textContent?.includes(text) === true,
    ),
  );
}

module('initial completion', function (hooks) {
  setupRenderingTest(hooks);

  test('allows the completion to be cleared', async function (assert) {
    const scope = effectScope(this.owner);
    const completion = useCompletion(scope, {
      id: 'clear-initial-completion',
      initialCompletion: 'Previous completion',
    });

    await waitFor(() => check(completion.completion === 'Previous completion'));

    // setCompletion('')
    completion.completion = '';

    await waitFor(() => check(completion.completion === ''));
    assert.strictEqual(completion.completion, '');

    scope.stop();
  });

  test('preserves a cleared completion when reusing an id', async function (assert) {
    const scope = effectScope(this.owner);
    const first = useCompletion(scope, {
      id: 'reuse-cleared-initial-completion',
      initialCompletion: 'Previous completion',
    });

    await waitFor(() => check(first.completion === 'Previous completion'));

    first.completion = '';

    await waitFor(() => check(first.completion === ''));

    const second = useCompletion(scope, {
      id: 'reuse-cleared-initial-completion',
      initialCompletion: 'Different initial completion',
    });

    assert.strictEqual(second.completion, '');
    scope.stop();
  });

  test('shows an empty completion while a request is pending', async function (assert) {
    let releaseResponse!: () => void;
    const responseGate = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });
    const scope = effectScope(this.owner);
    const completion = useCompletion(scope, {
      id: 'clear-initial-completion-on-request',
      initialCompletion: 'Previous completion',
      streamProtocol: 'text',
      fetch: async () => {
        await responseGate;
        return new Response('');
      },
    });

    await waitFor(() => check(completion.completion === 'Previous completion'));

    const request = completion.complete('New prompt');

    await waitFor(() => check(completion.completion === ''));
    assert.strictEqual(completion.completion, '');

    releaseResponse();
    await request;
    scope.stop();
  });

  test('preserves an empty completion response', async function (assert) {
    const scope = effectScope(this.owner);
    const completion = useCompletion(scope, {
      id: 'empty-completion-response',
      initialCompletion: 'Previous completion',
      streamProtocol: 'text',
      fetch: async () => new Response(''),
    });

    await waitFor(() => check(completion.completion === 'Previous completion'));

    await completion.complete('New prompt');

    await waitFor(() => check(completion.completion === ''));
    assert.strictEqual(completion.completion, '');

    scope.stop();
  });
});

module('stream data stream', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  hooks.beforeEach(async function () {
    await render(<template><TestCompletionComponent /></template>);
  });

  test('should show streamed response', async function (assert) {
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

    await typeAndEnter('hi');

    await waitForText('completion', 'Hello, world.');
    assert.dom('[data-testid="completion"]').hasText('Hello, world.');
  });

  module('loading state', function () {
    test('should show loading state', async function (assert) {
      const controller = new TestResponseController();
      server.urls['/api/completion'].response = {
        type: 'controlled-stream',
        controller,
      };

      await typeAndEnter('hi');

      await waitForText('loading', 'true');
      assert.dom('[data-testid="loading"]').hasText('true');

      void controller.write(formatChunk({ type: 'text-start', id: '0' }));
      void controller.write(
        formatChunk({ type: 'text-delta', id: '0', delta: 'Hello' }),
      );
      void controller.write(formatChunk({ type: 'text-end', id: '0' }));
      void controller.close();

      await waitForText('loading', 'false');
      assert.dom('[data-testid="loading"]').hasText('false');
    });

    test('should reset loading state on error', async function (assert) {
      server.urls['/api/completion'].response = {
        type: 'error',
        status: 404,
        body: 'Not found',
      };

      await typeAndEnter('hi');

      // `findByTestId` + `toHaveTextContent('false')`: wait for the request to fail
      await waitFor(() =>
        check(find('[data-testid="error"]')?.textContent !== ''),
      );
      assert.dom('[data-testid="loading"]').hasText('false');
    });
  });
});

module('stream data stream', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);
  hooks.beforeEach(async function () {
    await render(<template><TestCompletionTextStreamComponent /></template>);
  });

  test('should show streamed response', async function (assert) {
    server.urls['/api/completion'].response = {
      type: 'stream-chunks',
      chunks: ['Hello', ',', ' world', '.'],
    };

    await typeAndEnter('hi');

    await waitForText('completion', 'Hello, world.');
    assert.dom('[data-testid="completion"]').hasText('Hello, world.');
  });
});
