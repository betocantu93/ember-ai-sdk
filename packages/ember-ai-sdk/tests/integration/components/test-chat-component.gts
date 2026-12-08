// Port of upstream vue/src/TestChatComponent.vue
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { Chat } from '#src/index.ts';
import {
  errorText,
  messageLabel,
  stringify,
} from '../../helpers/chat-ui-helpers.ts';

export default class TestChatComponent extends Component {
  @tracked onFinishCalls: unknown[] = [];

  chat = new Chat({
    onFinish: (options) => {
      this.onFinishCalls = [...this.onFinishCalls, options];
    },
  });

  append = () => this.chat.sendMessage({ text: 'hi' });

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
      <div data-testid="on-finish-calls">{{stringify this.onFinishCalls}}</div>
    </div>
  </template>
}
