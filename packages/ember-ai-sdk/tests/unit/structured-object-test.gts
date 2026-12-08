// Port of @ai-sdk/svelte src/structured-object.svelte.test.ts (vercel/ai f6c4ee45).
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render } from '@ember/test-helpers';
import Component from '@glimmer/component';
import type Owner from '@ember/owner';
import { z } from 'zod/v4';
import type { FlexibleSchema } from 'ai';
import { StructuredObject, useObject } from '#src/index.ts';
import {
  createTestServer,
  setupTestServer,
  TestResponseController,
} from '../helpers/test-server.ts';
import {
  any,
  assertMatches,
  fn,
  waitFor,
  check,
  plain,
} from '../helpers/expect.ts';

const server = createTestServer({
  '/api/object': {},
});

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

/**
 * tests/structured-object-synchronization.svelte: two `StructuredObject`s with the same id under
 * one `createAIContext()`. Here two components each call `useObject(this, { id, api, schema })`;
 * they share state through their owner.
 */
type AnyObject = StructuredObject<FlexibleSchema, any>;
interface ObjectSyncSignature {
  Args: {
    id?: string;
    api: string;
    schema: FlexibleSchema;
    register: (object: AnyObject) => void;
  };
}
class StructuredObjectSynchronization extends Component<ObjectSyncSignature> {
  object: AnyObject;
  constructor(owner: Owner, args: ObjectSyncSignature['Args']) {
    super(owner, args);
    this.object = useObject(this, {
      id: args.id,
      api: args.api,
      schema: args.schema,
    });
    args.register(this.object);
  }
  // like the Svelte component, it renders nothing
  <template></template>
}

async function renderSynchronization(props: {
  id: string;
  api: string;
  schema: FlexibleSchema;
}) {
  const objects: AnyObject[] = [];
  const register = (object: AnyObject) => objects.push(object);
  await render(
    <template>
      <StructuredObjectSynchronization
        @id={{props.id}}
        @api={{props.api}}
        @schema={{props.schema}}
        @register={{register}}
      />
      <StructuredObjectSynchronization
        @id={{props.id}}
        @api={{props.api}}
        @schema={{props.schema}}
        @register={{register}}
      />
    </template>,
  );
  const [object1, object2] = objects as [AnyObject, AnyObject];
  return { object1, object2 };
}

module('text stream', function (hooks) {
  setupTestServer(hooks, server);

  const schema = z.object({ content: z.string() });
  let structuredObject: StructuredObject<typeof schema>;

  hooks.beforeEach(() => {
    structuredObject = new StructuredObject({
      api: '/api/object',
      schema,
    });
  });

  module('when the API returns "Hello, world!"', function (hooks) {
    hooks.beforeEach(async () => {
      server.urls['/api/object'].response = {
        type: 'stream-chunks',
        chunks: ['{ ', '"content": "Hello, ', 'world', '!"', ' }'],
      };
      await structuredObject.submit('test-input');
    });

    test('should render the stream', function (assert) {
      assert.deepEqual(plain(structuredObject.object), {
        content: 'Hello, world!',
      });
    });

    test('should send the correct input to the API', async function (assert) {
      assert.strictEqual(await server.calls[0]!.requestBodyJson, 'test-input');
    });

    test('should not have an error', function (assert) {
      assert.strictEqual(structuredObject.error, undefined);
    });
  });

  module('loading', function () {
    test('should be true while loading', async function (assert) {
      const controller = new TestResponseController();
      server.urls['/api/object'].response = {
        type: 'controlled-stream',
        controller,
      };

      void controller.write('{"content": ');
      const submitOperation = structuredObject.submit('test-input');

      await waitFor(() => {
        check(structuredObject.loading === true);
      });

      void controller.write('"Hello, world!"}');
      void controller.close();
      await submitOperation;

      assert.false(structuredObject.loading);
    });
  });

  module('stop', function () {
    test('should abort the stream and not consume any more data', async function (assert) {
      const controller = new TestResponseController();
      server.urls['/api/object'].response = {
        type: 'controlled-stream',
        controller,
      };

      void controller.write('{"content": "h');
      const submitOperation = structuredObject.submit('test-input');

      await waitFor(() => {
        check(structuredObject.loading === true, 'loading');
        check(
          JSON.stringify(structuredObject.object) === '{"content":"h"}',
          'object',
        );
      });

      structuredObject.stop();

      await waitFor(() => {
        check(structuredObject.loading === false);
      });

      await assertRejects(
        assert,
        controller.write('ello, world!"}'),
        'controller.write',
      );
      await assertRejects(assert, controller.close(), 'controller.close');
      await submitOperation;

      assert.false(structuredObject.loading);
      assert.deepEqual(plain(structuredObject.object), { content: 'h' });
    });

    test('should stop and clear the object state after a call to submit then clear', async function (assert) {
      const controller = new TestResponseController();
      server.urls['/api/object'].response = {
        type: 'controlled-stream',
        controller,
      };

      void controller.write('{"content": "h');
      const submitOperation = structuredObject.submit('test-input');

      await waitFor(() => {
        check(structuredObject.loading === true, 'loading');
        check(
          JSON.stringify(structuredObject.object) === '{"content":"h"}',
          'object',
        );
      });

      structuredObject.clear();

      await waitFor(() => {
        check(structuredObject.loading === false);
      });

      await assertRejects(
        assert,
        controller.write('ello, world!"}'),
        'controller.write',
      );
      await assertRejects(assert, controller.close(), 'controller.close');
      await submitOperation;

      assert.false(structuredObject.loading);
      assert.strictEqual(structuredObject.error, undefined);
      assert.strictEqual(structuredObject.object, undefined);
    });
  });

  module('when the API returns a 404', function () {
    test('should produce the correct error state', async function (assert) {
      server.urls['/api/object'].response = {
        type: 'error',
        status: 404,
        body: 'Not found',
      };

      await structuredObject.submit('test-input');
      assert.true(structuredObject.error instanceof Error);
      assert.strictEqual(structuredObject.error?.message, 'Not found');
      assert.false(structuredObject.loading);
    });
  });

  module('when the API returns an error with an empty body', function () {
    test('should use the fallback error message', async function (assert) {
      server.urls['/api/object'].response = {
        type: 'error',
        status: 502,
        body: '',
      };

      await structuredObject.submit('test-input');
      assert.true(structuredObject.error instanceof Error);
      assert.strictEqual(
        structuredObject.error?.message,
        'Failed to fetch the response.',
      );
      assert.false(structuredObject.loading);
    });
  });

  module('onFinish', function () {
    test('should be called with an object when the stream finishes and the object matches the schema', async function (assert) {
      server.urls['/api/object'].response = {
        type: 'stream-chunks',
        chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
      };

      const onFinish = fn();
      const structuredObjectWithOnFinish = new StructuredObject({
        api: '/api/object',
        schema: z.object({ content: z.string() }),
        onFinish,
      });
      await structuredObjectWithOnFinish.submit('test-input');

      assertMatches(assert, onFinish.mock.calls, [
        [
          {
            object: { content: 'Hello, world!' },
            error: undefined,
          },
        ],
      ]);
    });

    test('should be called with an error when the stream finishes and the object does not match the schema', async function (assert) {
      server.urls['/api/object'].response = {
        type: 'stream-chunks',
        chunks: ['{ ', '"content-wrong": "Hello, ', 'world', '!"', '}'],
      };

      const onFinish = fn();
      const structuredObjectWithOnFinish = new StructuredObject({
        api: '/api/object',
        schema: z.object({ content: z.string() }),
        onFinish,
      });
      await structuredObjectWithOnFinish.submit('test-input');

      assertMatches(assert, onFinish.mock.calls, [
        [
          {
            object: undefined,
            error: any(Error),
          },
        ],
      ]);
    });
  });

  test('should send custom headers', async function (assert) {
    server.urls['/api/object'].response = {
      type: 'stream-chunks',
      chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
    };

    const structuredObjectWithCustomHeaders = new StructuredObject({
      api: '/api/object',
      schema: z.object({ content: z.string() }),
      headers: {
        Authorization: 'Bearer TEST_TOKEN',
        'X-Custom-Header': 'CustomValue',
      },
    });

    await structuredObjectWithCustomHeaders.submit('test-input');

    assert.deepEqual(server.calls[0]!.requestHeaders, {
      'content-type': 'application/json',
      authorization: 'Bearer TEST_TOKEN',
      'x-custom-header': 'CustomValue',
    });
  });

  test('should send custom headers from a Headers instance', async function (assert) {
    server.urls['/api/object'].response = {
      type: 'stream-chunks',
      chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
    };

    const structuredObjectWithCustomHeaders = new StructuredObject({
      api: '/api/object',
      schema: z.object({ content: z.string() }),
      headers: new Headers({
        Authorization: 'Bearer TEST_TOKEN',
        'X-Custom-Header': 'CustomValue',
      }),
    });

    await structuredObjectWithCustomHeaders.submit('test-input');

    assert.deepEqual(server.calls[0]!.requestHeaders, {
      'content-type': 'application/json',
      authorization: 'Bearer TEST_TOKEN',
      'x-custom-header': 'CustomValue',
    });
  });

  test('should send custom credentials', async function (assert) {
    server.urls['/api/object'].response = {
      type: 'stream-chunks',
      chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
    };

    const structuredObjectWithCustomCredentials = new StructuredObject({
      api: '/api/object',
      schema: z.object({ content: z.string() }),
      credentials: 'include',
    });

    await structuredObjectWithCustomCredentials.submit('test-input');

    assert.strictEqual(server.calls[0]!.requestCredentials, 'include');
  });

  test('should clear the object state after a call to clear', async function (assert) {
    server.urls['/api/object'].response = {
      type: 'stream-chunks',
      chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
    };

    const structuredObjectWithOnFinish = new StructuredObject({
      api: '/api/object',
      schema: z.object({ content: z.string() }),
    });

    await structuredObjectWithOnFinish.submit('test-input');

    assert.notStrictEqual(structuredObjectWithOnFinish.object, undefined);

    structuredObjectWithOnFinish.clear();

    assert.strictEqual(structuredObjectWithOnFinish.object, undefined);
    assert.strictEqual(structuredObjectWithOnFinish.error, undefined);
    assert.false(structuredObjectWithOnFinish.loading);
  });
});

module('synchronization', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);

  test('correctly synchronizes content between hook instances', async function (assert) {
    server.urls['/api/object'].response = {
      type: 'stream-chunks',
      chunks: ['{ ', '"content": "Hello, ', 'world', '!"', '}'],
    };

    const { object1, object2 } = await renderSynchronization({
      id: crypto.randomUUID(),
      api: '/api/object',
      schema: z.object({ content: z.string() }),
    });

    await object1.submit('hi');

    assert.deepEqual(plain(object1.object), { content: 'Hello, world!' });
    assert.deepEqual(plain(object2.object), plain(object1.object));
  });

  test('correctly synchronizes loading and error state between hook instances', async function (assert) {
    const controller = new TestResponseController();
    server.urls['/api/object'].response = {
      type: 'controlled-stream',
      controller,
    };

    const { object1, object2 } = await renderSynchronization({
      id: crypto.randomUUID(),
      api: '/api/object',
      schema: z.object({ content: z.string() }),
    });

    const submitOperation = object1.submit('hi');

    await waitFor(() => {
      check(object1.loading === true, 'object1.loading');
      check(object2.loading === true, 'object2.loading');
    });

    void controller.write('{ "content": "Hello"');
    await waitFor(() => {
      check(
        JSON.stringify(object1.object) === '{"content":"Hello"}',
        'object1.object',
      );
      check(
        JSON.stringify(object2.object) === JSON.stringify(object1.object),
        'object2.object',
      );
    });

    void controller.error(new Error('Failed to be cool enough'));
    await submitOperation;

    assert.false(object1.loading);
    assert.false(object2.loading);
    assert.true(object1.error instanceof Error);
    assert.strictEqual(object1.error?.message, 'Failed to be cool enough');
    assert.true(object2.error instanceof Error);
    assert.strictEqual(object2.error?.message, 'Failed to be cool enough');
  });
});
