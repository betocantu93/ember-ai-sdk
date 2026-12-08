// Port of examples/nuxt-openai/pages/use-chat-messages/index.vue
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { useChat } from 'ember-ai-sdk';
import { createIdGenerator, type UIMessage } from 'ai';
import { nuxtChatTransport, textOf } from './nuxt-shared.ts';

const messages: UIMessage[] = [
  {
    id: 'message-0',
    role: 'user',
    parts: [{ type: 'text', text: 'Greetings.' }],
  },
  {
    id: 'message-1',
    role: 'assistant',
    parts: [{ type: 'text', text: 'Hello.' }],
  },
];

export default class UseChatMessagesExample extends Component {
  chat = useChat(this, {
    generateId: createIdGenerator({ prefix: 'msgc', size: 16 }),
    messages,
    transport: nuxtChatTransport(),
  });

  @tracked input = '';

  handleSubmit = (e: Event) => {
    e.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  updateInput = (e: Event) => {
    this.input = (e.target as HTMLInputElement).value;
  };

  <template>
    <div class="ai-example">
      {{#each this.chat.messages key="id" as |message|}}
        <div data-testid="message-{{message.role}}" data-message-id={{message.id}}>
          <strong>{{message.role}}: </strong>
          <span class="pre-wrap">{{textOf message}}</span>
        </div>
      {{/each}}

      <form {{on "submit" this.handleSubmit}}>
        <input value={{this.input}} placeholder="Say something..." {{on "input" this.updateInput}} />
      </form>
    </div>
  </template>
}
