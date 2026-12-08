// Port of @ai-sdk/vue src/use-object.ui.test.tsx (vercel/ai f6c4ee45), with TestUseObjectComponent.vue
// and TestUseObjectCustomTransportComponent.vue as template-tag components.
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, click, find } from '@ember/test-helpers';
import { on } from '@ember/modifier';
import { fn as curry } from '@ember/helper';
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { z } from 'zod/v4';
import { createAIContext, useObject } from '#src/index.ts';
import {
  createTestServer,
  setupTestServer,
  TestResponseController,
} from '../helpers/test-server.ts';
import { fn, waitFor, check } from '../helpers/expect.ts';
import {
  effectScope,
  str,
  stringify,
  watchSync,
} from '../helpers/completion-object-helpers.ts';

const server = createTestServer({
  '/api/use-object': {},
});

const schema = z.object({ content: z.string() });

/** TestUseObjectComponent.vue */
class TestUseObjectComponent extends Component {
  @tracked onFinishCalls: Array<{
    object: { content: string } | undefined;
    error: Error | undefined;
  }> = [];

  @tracked onErrorResult: Error | undefined = undefined;

  structuredObject = useObject(this, {
    api: '/api/use-object',
    schema,
    onError: (error) => {
      this.onErrorResult = error;
    },
    onFinish: (event) => {
      this.onFinishCalls = [...this.onFinishCalls, event];
    },
  });

  <template>
    <div>
      <div data-testid="loading">{{str this.structuredObject.loading}}</div>
      <div data-testid="object">{{stringify this.structuredObject.object}}</div>
      <div data-testid="error">{{str this.structuredObject.error}}</div>
      <button
        data-testid="submit-button"
        type="button"
        {{on "click" (curry this.structuredObject.submit "test-input")}}
      >
        Generate
      </button>
      <button
        data-testid="stop-button"
        type="button"
        {{on "click" this.structuredObject.stop}}
      >Stop</button>
      <button
        data-testid="clear-button"
        type="button"
        {{on "click" this.structuredObject.clear}}
      >Clear</button>
      <div data-testid="on-error-result">{{str this.onErrorResult}}</div>
      <div data-testid="on-finish-calls">{{stringify this.onFinishCalls}}</div>
    </div>
  </template>
}

/** TestUseObjectCustomTransportComponent.vue */
interface CustomTransportSignature {
  Args: {
    headers?: Record<string, string> | Headers;
    credentials?: RequestCredentials;
  };
}
class TestUseObjectCustomTransportComponent extends Component<CustomTransportSignature> {
  structuredObject = useObject(this, {
    api: '/api/use-object',
    schema,
    headers: this.args.headers,
    credentials: this.args.credentials,
  });

  <template>
    <div>
      <div data-testid="loading">{{str this.structuredObject.loading}}</div>
      <div data-testid="object">{{stringify this.structuredObject.object}}</div>
      <div data-testid="error">{{str this.structuredObject.error}}</div>
      <button
        data-testid="submit-button"
        type="button"
        {{on "click" (curry this.structuredObject.submit "test-input")}}
      >
        Generate
      </button>
      <button
        data-testid="stop-button"
        type="button"
        {{on "click" this.structuredObject.stop}}
      >Stop</button>
      <button
        data-testid="clear-button"
        type="button"
        {{on "click" this.structuredObject.clear}}
      >Clear</button>
    </div>
  </template>
}

const byTestId = (id: string) => `[data-testid="${id}"]`;
const textOf = (id: string) => find(byTestId(id))?.textContent ?? '';

/** `await expect(promise).rejects.toThrow()` */
async function assertRejects(
  assert: Assert,
  promise: Promise<unknown>,
  message: string,
) {
  try {
    await promise;
    assert.ok(false, `${message} should reject`);
  } catch {
    assert.ok(true, `${message} rejects`);
  }
}

module('text stream', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);

  module('basic component', function (hooks) {
    hooks.beforeEach(async function () {
      await render(<template><TestUseObjectComponent /></template>);
    });

    module("when the API returns 'Hello, world!'", function (hooks) {
      hooks.beforeEach(async function () {
        server.urls['/api/use-object'].response = {
          type: 'stream-chunks',
          chunks: ['{ ', '"content": "Hello, ', 'world', '!"'],
        };
        await click(byTestId('submit-button'));
      });

      test('should render stream', async function (assert) {
        await waitFor(() =>
          check(
            textOf('object').includes(
              JSON.stringify({ content: 'Hello, world!' }),
            ),
          ),
        );
        assert
          .dom(byTestId('object'))
          .includesText(JSON.stringify({ content: 'Hello, world!' }));
      });

      test("should send 'test' to the API", async function (assert) {
        assert.strictEqual(
          await server.calls[0]!.requestBodyJson,
          'test-input',
        );
      });

      test('should not have an error', async function (assert) {
        await waitFor(() => check(textOf('loading') === 'false'));
        assert.dom(byTestId('error')).hasNoText();
        assert.dom(byTestId('on-error-result')).hasNoText();
      });
    });

    module('isLoading', function () {
      test('should be true while loading', async function (assert) {
        const controller = new TestResponseController();
        server.urls['/api/use-object'].response = {
          type: 'controlled-stream',
          controller,
        };

        void controller.write('{"content": ');
        await click(byTestId('submit-button'));

        // wait for element "loading" to have text content "true":
        await waitFor(() => check(textOf('loading') === 'true'));
        assert.dom(byTestId('loading')).hasText('true');

        void controller.write('"Hello, world!"}');
        void controller.close();

        // wait for element "loading" to have text content "false":
        await waitFor(() => check(textOf('loading') === 'false'));
        assert.dom(byTestId('loading')).hasText('false');
      });
    });

    test('should abort the stream and not consume any more data', async function (assert) {
      const controller = new TestResponseController();
      server.urls['/api/use-object'].response = {
        type: 'controlled-stream',
        controller,
      };

      void controller.write('{"content": "h');
      await click(byTestId('submit-button'));

      // wait for element "loading" and "object" to have text content:
      await waitFor(() => check(textOf('loading') === 'true'));
      await waitFor(() => check(textOf('object').includes('{"content":"h"}')));

      // click stop button:
      await click(byTestId('stop-button'));

      // wait for element "loading" to have text content "false":
      await waitFor(() => check(textOf('loading') === 'false'));
      assert.dom(byTestId('loading')).hasText('false');

      // this should not be consumed any more:
      await assertRejects(
        assert,
        controller.write('ello, world!"}'),
        'controller.write',
      );
      await assertRejects(assert, controller.close(), 'controller.close');

      // should only show start of object:
      await waitFor(() => check(textOf('object').includes('{"content":"h"}')));
      assert.dom(byTestId('object')).hasText('{"content":"h"}');
    });

    test('should stop and clear the object state after a call to submit then clear', async function (assert) {
      const controller = new TestResponseController();
      server.urls['/api/use-object'].response = {
        type: 'controlled-stream',
        controller,
      };

      void controller.write('{"content": "h');
      await click(byTestId('submit-button'));

      await waitFor(() => check(textOf('loading') === 'true'));
      await waitFor(() => check(textOf('object').includes('{"content":"h"}')));

      await click(byTestId('clear-button'));

      await assertRejects(
        assert,
        controller.write('ello, world!"}'),
        'controller.write',
      );
      await assertRejects(assert, controller.close(), 'controller.close');

      await waitFor(() => {
        check(textOf('loading') === 'false', 'loading');
        check(textOf('error') === '', 'error');
        check(textOf('object') === '', 'object');
      });
      assert.dom(byTestId('loading')).hasText('false');
      assert.dom(byTestId('error')).hasNoText();
      assert.dom(byTestId('object')).hasNoText();
    });

    module('when the API returns a 404', function () {
      test('should render error', async function (assert) {
        server.urls['/api/use-object'].response = {
          type: 'error',
          status: 404,
          body: 'Not found',
        };

        await click(byTestId('submit-button'));

        await waitFor(() => check(textOf('error').includes('Not found')));
        assert.dom(byTestId('error')).includesText('Not found');
        assert.dom(byTestId('on-error-result')).includesText('Not found');
        assert.dom(byTestId('loading')).hasText('false');
      });
    });

    module('onFinish', function () {
      test('should be called with an object when the stream finishes and the object matches the schema', async function (assert) {
        server.urls['/api/use-object'].response = {
          type: 'stream-chunks',
          chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
        };

        await click(byTestId('submit-button'));

        const expected = JSON.stringify([
          { object: { content: 'Hello, world!' }, error: undefined },
        ]);
        await waitFor(() =>
          check(textOf('on-finish-calls').includes(expected)),
        );
        assert.dom(byTestId('on-finish-calls')).includesText(expected);
      });

      test('should be called with an error when the stream finishes and the object does not match the schema', async function (assert) {
        server.urls['/api/use-object'].response = {
          type: 'stream-chunks',
          chunks: ['{ ', '"content-wrong": "Hello, ', 'world', '!"', '}'],
        };

        await click(byTestId('submit-button'));

        await waitFor(() =>
          check(textOf('on-finish-calls').includes('ZodError')),
        );
        assert.dom(byTestId('on-finish-calls')).includesText('ZodError');
      });
    });

    test('should clear the object state after a call to clear', async function (assert) {
      server.urls['/api/use-object'].response = {
        type: 'stream-chunks',
        chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
      };

      await click(byTestId('submit-button'));

      await waitFor(() =>
        check(
          textOf('object').includes(
            JSON.stringify({ content: 'Hello, world!' }),
          ),
        ),
      );
      assert
        .dom(byTestId('object'))
        .includesText(JSON.stringify({ content: 'Hello, world!' }));

      await click(byTestId('clear-button'));

      await waitFor(() => {
        check(textOf('object') === '', 'object');
        check(textOf('error') === '', 'error');
        check(textOf('loading') === 'false', 'loading');
      });
      assert.dom(byTestId('object')).hasNoText();
      assert.dom(byTestId('error')).hasNoText();
      assert.dom(byTestId('loading')).hasText('false');
    });
  });

  module('custom transport', function () {
    // it.each([...])('should send custom headers from $name', ...)
    const customHeaderCases = [
      {
        name: 'a plain record',
        headers: {
          Authorization: 'Bearer TEST_TOKEN',
          'X-Custom-Header': 'CustomValue',
        } as Record<string, string> | Headers,
      },
      {
        name: 'a Headers instance',
        headers: new Headers({
          Authorization: 'Bearer TEST_TOKEN',
          'X-Custom-Header': 'CustomValue',
        }) as Record<string, string> | Headers,
      },
    ];
    for (const { name, headers } of customHeaderCases) {
      test(`should send custom headers from ${name}`, async function (assert) {
        server.urls['/api/use-object'].response = {
          type: 'stream-chunks',
          chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
        };
        await render(
          <template>
            <TestUseObjectCustomTransportComponent @headers={{headers}} />
          </template>,
        );

        await click(byTestId('submit-button'));
        await waitFor(() => check(server.calls.length > 0));

        assert.deepEqual(server.calls[0]!.requestHeaders, {
          'content-type': 'application/json',
          authorization: 'Bearer TEST_TOKEN',
          'x-custom-header': 'CustomValue',
        });
      });
    }

    // it.each([...])('should let custom headers from $name override the default content type', ...)
    const contentTypeCases = [
      {
        name: 'a plain record',
        headers: { 'Content-Type': 'text/plain' } as
          Record<string, string> | Headers,
      },
      {
        name: 'a Headers instance',
        headers: new Headers({ 'Content-Type': 'text/plain' }) as
          Record<string, string> | Headers,
      },
    ];
    for (const { name, headers } of contentTypeCases) {
      test(`should let custom headers from ${name} override the default content type`, async function (assert) {
        server.urls['/api/use-object'].response = {
          type: 'stream-chunks',
          chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
        };
        await render(
          <template>
            <TestUseObjectCustomTransportComponent @headers={{headers}} />
          </template>,
        );

        await click(byTestId('submit-button'));
        await waitFor(() => check(server.calls.length > 0));

        assert.deepEqual(server.calls[0]!.requestHeaders, {
          'content-type': 'text/plain',
        });
      });
    }

    test('should send custom credentials', async function (assert) {
      server.urls['/api/use-object'].response = {
        type: 'stream-chunks',
        chunks: ['{ ', '"content": "Authenticated ', 'content', '!"', '}'],
      };
      await render(
        <template>
          <TestUseObjectCustomTransportComponent @credentials="include" />
        </template>,
      );

      await click(byTestId('submit-button'));
      await waitFor(() => check(server.calls.length > 0));
      assert.strictEqual(server.calls[0]!.requestCredentials, 'include');
    });
  });
});

module('cancellation', function (hooks) {
  setupRenderingTest(hooks);

  test('stops a submission before its request starts', async function (assert) {
    const fetch = fn(async () => new Response('{"content":"unexpected"}'));
    const scope = effectScope(this.owner);
    const result = useObject(scope, {
      api: '/api/use-object',
      schema: z.object({ content: z.string() }),
      fetch,
    });

    const request = result.submit('test-input');
    // eslint-disable-next-line @typescript-eslint/await-thenable
    await result.stop();
    await request;

    assert.strictEqual(fetch.mock.calls.length, 0, 'fetch not called');
    assert.strictEqual(result.object, undefined);
    assert.false(result.loading);
    scope.stop();
  });

  test('stops a submission synchronously when loading starts', async function (assert) {
    const fetch = fn(async () => new Response('{"content":"unexpected"}'));
    let stopRequest: Promise<void> | undefined;
    const scope = effectScope(this.owner);

    // `watch(result.isLoading, ..., { flush: 'sync' })`: Ember has no synchronous watchers, so the
    // shared store (explicit context) gets a write hook on `loading`.
    const context = createAIContext();
    const id = 'stop-synchronously';
    const result = useObject(scope, {
      api: '/api/use-object',
      schema: z.object({ content: z.string() }),
      fetch,
      id,
      context,
    });
    watchSync(context.objects.get(id), 'loading', (isLoading) => {
      if (isLoading) {
        stopRequest = Promise.resolve(result.stop());
      }
    });

    const request = result.submit('test-input');
    await waitFor(() => check(stopRequest !== undefined));
    await stopRequest;

    assert.false(result.loading);
    await request;
    assert.strictEqual(fetch.mock.calls.length, 0, 'fetch not called');
    assert.strictEqual(result.object, undefined);
    assert.false(result.loading);
    scope.stop();
  });

  test('keeps a newer submission stoppable when an older stream closes', async function (assert) {
    const requests: Array<{
      controller: ReadableStreamDefaultController<Uint8Array>;
      signal: AbortSignal;
    }> = [];
    const fetch = fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const signal = init?.signal as AbortSignal;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          requests.push({ controller, signal });
          signal.addEventListener('abort', () => {
            controller.error(new DOMException('Aborted', 'AbortError'));
          });
        },
      });
      return new Response(body);
    });
    const scope = effectScope(this.owner);
    const result = useObject(scope, {
      api: '/api/use-object',
      schema: z.object({ content: z.string() }),
      fetch,
    });

    const firstSubmission = result.submit('first-input');
    await waitFor(() => check(requests.length === 1));

    const secondSubmission = result.submit('second-input');
    requests[0]!.controller.close();
    await waitFor(() => check(requests.length === 2));

    // eslint-disable-next-line @typescript-eslint/await-thenable
    await result.stop();

    if (!requests[1]!.signal.aborted) {
      requests[1]!.controller.enqueue(
        new TextEncoder().encode('{"content":"unexpected"}'),
      );
      requests[1]!.controller.close();
    }

    await Promise.all([firstSubmission, secondSubmission]);
    assert.true(requests[1]!.signal.aborted, 'second request aborted');
    assert.strictEqual(result.object, undefined);
    assert.false(result.loading);
    scope.stop();
  });
});
