import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import Component from '@glimmer/component';
import type { UIMessage } from 'ai';
import type Owner from '@ember/owner';
import type { TOC } from '@ember/component/template-only';
import {
  Chat,
  MessageParts,
  type PartArgs,
  type PartComponents,
  type PartSignature,
} from '#src/index.ts';
import {
  createTestServer,
  setupTestServer,
  TestResponseController,
} from '../helpers/test-server.ts';
import { formatChunk } from '../helpers/stream.ts';
import { waitFor, check } from '../helpers/expect.ts';

type WeatherMessage = UIMessage<
  never,
  { weather: { city: string; temperature: number } },
  { getWeather: { input: { city: string }; output: { temperature: number } } }
>;

const TextPart: TOC<PartSignature<WeatherMessage, 'text'>> = <template>
  <p class="text">{{@part.text}}</p>
</template>;

const ReasoningPart: TOC<PartSignature<WeatherMessage, 'reasoning'>> =
  <template>
    <p class="reasoning">{{@part.text}}</p>
  </template>;

const WeatherTool: TOC<PartSignature<WeatherMessage, 'tool-getWeather'>> =
  <template>
    <div class="weather-tool" data-state={{@part.state}}>
      {{@part.input.city}}
      {{#if @part.output}}<span
          class="temperature"
        >{{@part.output.temperature}}</span>{{/if}}
    </div>
  </template>;

const WeatherData: TOC<PartSignature<WeatherMessage, 'data-weather'>> =
  <template>
    <div class="weather-data">{{@part.data.city}}:
      {{@part.data.temperature}}</div>
  </template>;

const AnyTool: TOC<PartSignature<WeatherMessage, 'tool'>> = <template>
  <div class="any-tool">{{@part.type}}</div>
</template>;
const AnyData: TOC<PartSignature<WeatherMessage, 'data'>> = <template>
  <div class="any-data">{{@part.type}}</div>
</template>;
const Fallback: TOC<PartSignature<WeatherMessage>> = <template>
  <div class="fallback">{{@part.type}} #{{@index}}</div>
</template>;

const message = (parts: WeatherMessage['parts']): WeatherMessage => ({
  id: 'm1',
  role: 'assistant',
  parts,
});

const server = createTestServer({ '/api/chat': {} });

module('Integration | MessageParts', function (hooks) {
  setupRenderingTest(hooks);
  setupTestServer(hooks, server);

  test('renders text parts as plain text without components', async function (assert) {
    const m = message([{ type: 'text', text: 'Hello' }]);
    await render(
      <template>
        <div id="out"><MessageParts @message={{m}} /></div>
      </template>,
    );
    assert.dom('#out').hasText('Hello');
  });

  test('renders no whitespace around parts', async function (assert) {
    const m = message([
      { type: 'text', text: 'Hello' },
      { type: 'text', text: ' world' },
    ]);
    await render(
      <template>
        <div id="out"><MessageParts @message={{m}} /></div>
      </template>,
    );
    assert.strictEqual(
      document.querySelector('#out')!.textContent,
      'Hello world',
    );
  });

  test('renders each part with the component registered for its type', async function (assert) {
    const components: PartComponents<WeatherMessage> = {
      text: TextPart,
      reasoning: ReasoningPart,
      'tool-getWeather': WeatherTool,
      'data-weather': WeatherData,
    };
    const m = message([
      { type: 'reasoning', text: 'thinking' },
      {
        type: 'tool-getWeather',
        toolCallId: 't1',
        state: 'output-available',
        input: { city: 'Berlin' },
        output: { temperature: 21 },
      },
      { type: 'data-weather', data: { city: 'Paris', temperature: 18 } },
      { type: 'text', text: 'Done' },
    ]);
    await render(
      <template>
        <MessageParts @message={{m}} @components={{components}} />
      </template>,
    );
    assert.dom('.reasoning').hasText('thinking');
    assert.dom('.weather-tool').hasAttribute('data-state', 'output-available');
    assert.dom('.weather-tool .temperature').hasText('21');
    assert.dom('.weather-data').hasText('Paris: 18');
    assert.dom('.text').hasText('Done');
  });

  test('falls back to the tool, data and default components', async function (assert) {
    const components: PartComponents<WeatherMessage> = {
      tool: AnyTool,
      data: AnyData,
      default: Fallback,
    };
    const m = message([
      {
        type: 'tool-getWeather',
        toolCallId: 't1',
        state: 'input-available',
        input: { city: 'Rome' },
      },
      { type: 'data-weather', data: { city: 'Rome', temperature: 30 } },
      { type: 'step-start' },
    ]);
    await render(
      <template>
        <MessageParts @message={{m}} @components={{components}} />
      </template>,
    );
    assert.dom('.any-tool').hasText('tool-getWeather');
    assert.dom('.any-data').hasText('data-weather');
    assert.dom('.fallback').hasText('step-start #2');
  });

  test('yields parts without a component to the block', async function (assert) {
    const components: PartComponents<WeatherMessage> = { text: TextPart };
    const m = message([
      { type: 'text', text: 'Hi' },
      {
        type: 'source-url',
        sourceId: 's1',
        url: 'https://example.com',
        title: 'Example',
      },
    ]);
    await render(
      <template>
        <MessageParts @message={{m}} @components={{components}} as |part index|>
          <span class="unmatched">{{part.type}}@{{index}}</span>
        </MessageParts>
      </template>,
    );
    assert.dom('.text').hasText('Hi');
    assert.dom('.unmatched').hasText('source-url@1');
  });

  test('passes @chat, @message and @index to part components', async function (assert) {
    let received: PartArgs<UIMessage, unknown> | undefined;
    class Spy extends Component<{ Args: PartArgs<UIMessage, unknown> }> {
      constructor(owner: Owner, args: PartArgs<UIMessage, unknown>) {
        super(owner, args);
        received = args;
      }
      <template>spy</template>
    }
    const chat = new Chat();
    const m: UIMessage = {
      id: 'x',
      role: 'assistant',
      parts: [{ type: 'text', text: 'a' }],
    };
    const components: PartComponents = { text: Spy };
    await render(
      <template>
        <MessageParts
          @message={{m}}
          @components={{components}}
          @chat={{chat}}
        />
      </template>,
    );
    assert.strictEqual(received?.chat, chat);
    assert.strictEqual(received?.message, m);
    assert.strictEqual(received?.index, 0);
  });

  test('streams into part components and mounts each part component once', async function (assert) {
    let mounted = 0;
    class CountingText extends Component<{
      Args: PartArgs<UIMessage, { type: 'text'; text: string }>;
    }> {
      constructor(
        owner: Owner,
        args: PartArgs<UIMessage, { type: 'text'; text: string }>,
      ) {
        super(owner, args);
        mounted++;
      }
      <template>
        <p class="streamed">{{@part.text}}</p>
      </template>
    }
    const components: PartComponents = {
      text: CountingText,
      reasoning: ReasoningPart as never,
    };
    const controller = new TestResponseController();
    server.urls['/api/chat'].response = {
      type: 'controlled-stream',
      controller,
    };
    const chat = new Chat();

    await render(
      <template>
        {{#each chat.messages key="id" as |m|}}
          <div class="message {{m.role}}"><MessageParts
              @message={{m}}
              @components={{components}}
            /></div>
        {{/each}}
      </template>,
    );

    const sending = chat.sendMessage({ text: 'hi' });
    await waitFor(() => check(chat.status === 'submitted'));
    await controller.write(formatChunk({ type: 'start', messageId: 'a1' }));
    await controller.write(formatChunk({ type: 'reasoning-start', id: 'r' }));
    await controller.write(
      formatChunk({ type: 'reasoning-delta', id: 'r', delta: 'hmm' }),
    );
    await controller.write(formatChunk({ type: 'reasoning-end', id: 'r' }));
    await controller.write(formatChunk({ type: 'text-start', id: '0' }));
    for (const word of ['Hello', ',', ' world']) {
      await controller.write(
        formatChunk({ type: 'text-delta', id: '0', delta: word }),
      );
    }
    await waitFor(() =>
      check(
        document.querySelector('.assistant .streamed')?.textContent ===
          'Hello, world',
      ),
    );
    await controller.write(formatChunk({ type: 'text-end', id: '0' }));
    await controller.close();
    await sending;
    await settled();

    assert.dom('.assistant .reasoning').hasText('hmm');
    assert.dom('.assistant .streamed').hasText('Hello, world');
    // one for the user message, one for the assistant text part
    assert.strictEqual(mounted, 2);
  });
});
