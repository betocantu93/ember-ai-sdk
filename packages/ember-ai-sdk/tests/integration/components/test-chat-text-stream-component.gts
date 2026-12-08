// Port of upstream vue/src/TestChatTextStreamComponent.vue
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { TextStreamChatTransport } from 'ai';
import { Chat } from '#src/index.ts';
import { messageLabel, stringify } from '../../helpers/chat-ui-helpers.ts';

export default class TestChatTextStreamComponent extends Component {
  @tracked onFinishCalls: unknown[] = [];

  chat = new Chat({
    onFinish: (options) => {
      this.onFinishCalls = [...this.onFinishCalls, options];
    },
    transport: new TextStreamChatTransport({
      api: '/api/chat',
    }),
  });

  append = () =>
    this.chat.sendMessage({
      text: 'hi',
    });

  <template>
    <div>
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
