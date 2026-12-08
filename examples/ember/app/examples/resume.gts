// Port of examples/ai-e2e-next/app/chat/resume/chat.tsx (used by the `resume` and `resume/:id` pages)
//
// Upstream (React) passes `resume: autoResume` to `useChat`. The Ember `Chat`, like the Svelte one,
// has no `resume` option: the page calls `chat.resumeStream()` itself when it is created.
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { MessageParts, useChat, type PartComponents, type PartSignature } from 'ember-ai-sdk';
import type { TOC } from '@ember/component/template-only';
import type Owner from '@ember/owner';
import ChatInput from '../components/chat-input.gts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = [
  'Count to thirty, slowly',
  'Tell me a long story',
];

const base = import.meta.env.BASE_URL;

const TextPart: TOC<PartSignature<UIMessage, 'text'>> = <template>
  <div class="text-part">{{@part.text}}</div>
</template>;

const parts: PartComponents<UIMessage> = { text: TextPart };

export interface ResumeChatSignature {
  Args: {
    id: string;
    autoResume: boolean;
    initialMessages?: UIMessage[];
  };
}

export default class ResumeChat extends Component<ResumeChatSignature> {
  chat = useChat(this, {
    id: this.args.id,
    messages: this.args.initialMessages ?? [],
    transport: new DefaultChatTransport({ api: '/api/chat/resume' }),
    onError: error => {
      console.error('Error streaming text:', error);
    },
  });

  constructor(owner: Owner, args: ResumeChatSignature['Args']) {
    super(owner, args);
    if (this.args.autoResume) void this.chat.resumeStream();
  }

  get isBusy() {
    return this.chat.status === 'submitted' || this.chat.status === 'streaming';
  }

  send = (text: string) => void this.chat.sendMessage({ text });
  stop = () => void this.chat.stop();
  retry = () => void this.chat.regenerate();

  <template>
    <div class="e2e-chat resume">
      <a href="{{base}}resume/{{@id}}" target="_noblank" data-testid="chat-link">
        Chat Id: {{@id}}
      </a>

      <div data-testid="status">Status: {{this.chat.status}}</div>

      {{#each this.chat.messages key="id" as |message|}}
        <div class="message-row" data-testid="message-{{message.role}}">
          <div class="message-role">
            {{if (eq message.role "user") "User: " "AI: "}}
          </div>

          <div class="message-body">
            <div class="small muted">{{message.id}}</div>
            <MessageParts @message={{message}} @components={{parts}} />
          </div>
        </div>
      {{/each}}

      {{#if this.isBusy}}
        <div class="muted">
          {{#if (eq this.chat.status "submitted")}}<div>Loading...</div>{{/if}}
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
