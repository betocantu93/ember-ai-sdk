/**
 * Granularity of streaming updates (DESIGN.md section 3): a long conversation, then a long
 * streamed answer. Each token must touch only the text of the streaming part.
 */
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import { concat } from '@ember/helper';
import { Chat, MessageParts } from '#src/index.ts';
import {
  createTestServer,
  setupTestServer,
  TestResponseController,
} from '../helpers/test-server.ts';
import { conversation, formatChunk, Probes } from '../helpers/stream.ts';
import { waitFor, check } from '../helpers/expect.ts';

const server = createTestServer({ '/api/chat': {} });

const textOf = (part: { type: string }): string =>
  'text' in part ? String(part.text) : '';

const MESSAGES = 200;
const TOKENS = 500;

module('Performance | streaming render granularity', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);

  for (const throttle of [undefined, 50]) {
    test(`${MESSAGES} messages + ${TOKENS} streamed tokens: only the streaming text updates (throttle: ${throttle ?? 'none'})`, async function (assert) {
      const probes = new Probes();
      const p = probes.probe;
      const chat = new Chat({ messages: conversation(MESSAGES), throttle });
      const controller = new TestResponseController();
      server.urls['/api/chat'].response = {
        type: 'controlled-stream',
        controller,
      };

      await render(
        <template>
          <div id="list" data-count={{p "list" chat.messages.length}}>
            {{#each chat.messages key="id" as |message|}}
              <div
                class="message"
                data-id={{message.id}}
                data-role={{p "role" message.role}}
              >
                <MessageParts @message={{message}} as |part|>
                  {{part.type}}
                </MessageParts>
                {{#each message.parts as |part|}}
                  <span class="probe" hidden>{{p
                      (concat "text:" message.id)
                      (textOf part)
                    }}</span>
                {{/each}}
              </div>
            {{/each}}
          </div>
          <span id="status">{{chat.status}}</span>
        </template>,
      );
      assert.strictEqual(
        probes.get('role'),
        MESSAGES,
        'every message rendered once',
      );

      const sending = chat.sendMessage({ text: 'stream please' });
      await waitFor(() => check(chat.status === 'submitted'));
      await settled();
      probes.reset();

      const records: MutationRecord[] = [];
      const observer = new MutationObserver((list) => records.push(...list));
      observer.observe(document.querySelector('#list')!, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      });

      const started = performance.now();
      await controller.write(
        formatChunk({ type: 'start', messageId: 'streaming' }),
      );
      await controller.write(formatChunk({ type: 'text-start', id: '0' }));
      for (let i = 0; i < TOKENS; i++) {
        await controller.write(
          formatChunk({ type: 'text-delta', id: '0', delta: `t${i} ` }),
        );
        if (i % 50 === 0) await settled();
      }
      await controller.write(formatChunk({ type: 'text-end', id: '0' }));
      await controller.close();
      await sending;
      await settled();
      const elapsed = performance.now() - started;
      observer.disconnect();

      const streaming = document.querySelector('[data-id="streaming"]')!;
      assert.ok(
        streaming.textContent.includes(`t${TOKENS - 1}`),
        'the whole answer rendered',
      );

      // the list re-rendered for the appended assistant message only
      assert.strictEqual(
        probes.get('list'),
        1,
        'list length evaluated once (one new message)',
      );
      assert.strictEqual(
        probes.get('role'),
        1,
        'only the new message row rendered',
      );
      for (let i = 0; i < MESSAGES; i++) {
        if (probes.get(`text:m${i}`) !== 0) {
          assert.ok(
            false,
            `text of earlier message m${i} re-evaluated ${probes.get(`text:m${i}`)} times`,
          );
        }
      }
      const outside = records.filter((record) => {
        const node =
          record.target instanceof Element
            ? record.target
            : record.target.parentElement;
        // the list itself changes once: the new row is inserted and data-count goes up by one
        return !(
          streaming.contains(node) ||
          record.target === document.querySelector('#list')
        );
      });
      assert.strictEqual(
        outside.length,
        0,
        `no DOM mutation outside the streaming message ${outside
          .map(
            (r) =>
              `${r.type}:${(r.target as Element).outerHTML?.slice(0, 80) ?? r.target.textContent}`,
          )
          .join(', ')}`,
      );

      const textEvaluations = probes.get('text:streaming');
      assert.ok(
        textEvaluations >= 1,
        `streaming text evaluated ${textEvaluations} times`,
      );
      if (throttle === undefined) {
        assert.ok(
          textEvaluations <= TOKENS + 2,
          'at most one text update per token',
        );
      }

      console.log(
        `[perf] throttle=${throttle ?? 'none'}: ${TOKENS} tokens over ${MESSAGES} messages in ${elapsed.toFixed(0)}ms, ` +
          `${textEvaluations} text updates, ${records.length} DOM mutations (all inside the streaming message)`,
      );
    });
  }
});
