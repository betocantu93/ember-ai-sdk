// Port of upstream vue/src/TestChatReloadComponent.vue
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { generateId } from 'ai';
import { mockId } from '@ai-sdk/provider-utils/test';
import { Chat } from '#src/index.ts';
import { messageLabel } from '../../helpers/chat-ui-helpers.ts';

export default class TestChatReloadComponent extends Component {
  chat = new Chat({
    id: generateId(),
    generateId: mockId(),
  });

  append = () => this.chat.sendMessage({ text: 'hi' });

  regenerate = () =>
    this.chat.regenerate({
      body: { 'request-body-key': 'request-body-value' },
      headers: { 'header-key': 'header-value' },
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

      <button
        type="button"
        data-testid="do-regenerate"
        {{on "click" this.regenerate}}
      ></button>
    </div>
  </template>
}
