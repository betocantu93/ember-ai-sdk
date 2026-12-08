// Port of examples/ai-e2e-next/app/chat/reasoning/page.tsx
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import type { TOC } from '@ember/component/template-only';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { MessageParts, useChat, type PartComponents, type PartSignature } from 'ember-ai-sdk';
import ChatInput from '../components/chat-input.gts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = [
  'Why is the sky blue?',
  'How do rainbows form?',
];

const TextPart: TOC<PartSignature<UIMessage, 'text'>> = <template>
  <pre class="text-part">{{@part.text}}</pre>
</template>;

const ReasoningPart: TOC<PartSignature<UIMessage, 'reasoning'>> = <template>
  <pre class="reasoning-part">{{@part.text}}</pre>
</template>;

const parts: PartComponents<UIMessage> = { text: TextPart, reasoning: ReasoningPart };

export default class ReasoningExample extends Component {
  chat = useChat(this, {
    transport: new DefaultChatTransport({ api: '/api/chat/reasoning' }),
  });

  send = (text: string) => void this.chat.sendMessage({ text });
  stop = () => void this.chat.stop();
  retry = () => void this.chat.regenerate();

  <template>
    <div class="e2e-chat">
      {{#each this.chat.messages key="id" as |message|}}
        <div class="message-row" data-testid="message-{{message.role}}">
          <div class="message-role">{{if (eq message.role "user") "User:" "AI:"}}</div>
          <div class="message-body">
            <MessageParts @message={{message}} @components={{parts}} />
          </div>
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
