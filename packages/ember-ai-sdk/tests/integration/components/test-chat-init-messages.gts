// Port of upstream vue/src/TestChatInitMessages.vue
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import type { UIMessage } from 'ai';
import { Chat } from '#src/index.ts';
import { errorText, messageLabel } from '../../helpers/chat-ui-helpers.ts';

export default class TestChatInitMessages extends Component {
  messages: UIMessage[] = [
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

  chat = new Chat({
    messages: this.messages,
  });

  append = () => this.chat.sendMessage({ text: 'Hi.' });

  <template>
    <div>
      <div data-testid="status">{{this.chat.status}}</div>
      <div data-testid="error">{{errorText this.chat.error}}</div>
      {{#each this.chat.messages as |m idx|}}
        <div data-testid="message-{{idx}}">{{messageLabel m}}</div>
      {{/each}}

      <button
        type="button"
        data-testid="do-append"
        {{on "click" this.append}}
      ></button>
    </div>
  </template>
}
