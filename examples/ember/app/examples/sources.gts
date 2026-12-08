// Port of examples/ai-e2e-next/app/chat/sources/page.tsx
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import type { TOC } from '@ember/component/template-only';
import { DefaultChatTransport, type SourceUrlUIPart } from 'ai';
import { MessageParts, useChat, type PartComponents, type PartSignature } from 'ember-ai-sdk';
import ChatInput from '../components/chat-input.gts';
import type { SourcesChatMessage } from '#server/routes/sources.ts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = [
  'Streaming UI in Ember',
  'What is the AI SDK?',
];

const json = (value: unknown) => JSON.stringify(value, null, 2);
const isInput = (state: string) => state === 'input-available' || state === 'input-streaming';
const doneText = (count: number | undefined) => `\n\nDONE - ${count} results`;
const sourceLabel = (part: SourceUrlUIPart) => part.title ?? new URL(part.url).hostname;

const TextPart: TOC<PartSignature<SourcesChatMessage, 'text'>> = <template>
  <div class="text-part">{{@part.text}}</div>
</template>;

const WebSearchPart: TOC<PartSignature<SourcesChatMessage, 'tool-web_search'>> = <template>
  {{#if (isInput @part.state)}}
    <pre class="code-block" data-testid="web-search">{{json @part.input}}</pre>
  {{else if (eq @part.state "output-available")}}
    <pre class="code-block" data-testid="web-search">{{json @part.input}}{{doneText @part.output.length}}</pre>
  {{/if}}
</template>;

const SourceUrlPart: TOC<PartSignature<SourcesChatMessage, 'source-url'>> = <template>
  <span data-testid="source">[<a href={{@part.url}} target="_blank" class="source-link">{{sourceLabel @part}}</a>]</span>
</template>;

const parts: PartComponents<SourcesChatMessage> = {
  text: TextPart,
  'tool-web_search': WebSearchPart,
  'source-url': SourceUrlPart,
};

export default class SourcesExample extends Component {
  chat = useChat<SourcesChatMessage>(this, {
    transport: new DefaultChatTransport({ api: '/api/chat/sources' }),
  });

  send = (text: string) => void this.chat.sendMessage({ text });
  stop = () => void this.chat.stop();
  retry = () => void this.chat.regenerate();

  <template>
    <div class="e2e-chat">
      {{#each this.chat.messages key="id" as |message|}}
        <div class="message" data-testid="message-{{message.role}}">
          {{if (eq message.role "user") "User: " "AI: "}}
          <MessageParts @message={{message}} @components={{parts}} />
        </div>
      {{/each}}

      {{#if (eq this.chat.status "submitted")}}
        <div class="muted">
          <div>Loading...</div>
          <button type="button" class="outline" {{on "click" this.stop}}>Stop</button>
        </div>
      {{else if (eq this.chat.status "streaming")}}
        <div class="muted">
          <button type="button" class="outline" {{on "click" this.stop}}>Stop</button>
        </div>
      {{/if}}

      {{#if this.chat.error}}
        <div>
          <div class="error">An error occurred.</div>
          <button type="button" class="outline" {{on "click" this.retry}}>Retry</button>
        </div>
      {{/if}}

      <ChatInput @status={{this.chat.status}} @onSubmit={{this.send}} @suggestions={{SUGGESTIONS}} />
    </div>
  </template>
}
