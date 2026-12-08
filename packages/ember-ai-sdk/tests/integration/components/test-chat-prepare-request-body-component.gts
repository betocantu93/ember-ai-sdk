// Port of upstream vue/src/TestChatPrepareRequestBodyComponent.vue
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { DefaultChatTransport } from 'ai';
import { Chat } from '#src/index.ts';
import { messageLabel, stringify } from '../../helpers/chat-ui-helpers.ts';

export default class TestChatPrepareRequestBodyComponent extends Component {
  @tracked options: unknown;

  chat = new Chat({
    transport: new DefaultChatTransport({
      api: '/api/chat',
      prepareSendMessagesRequest: (optionsArg) => {
        this.options = JSON.parse(JSON.stringify(optionsArg)) as unknown;
        return {
          body: { 'body-key': 'body-value' },
          headers: { 'header-key': 'header-value' },
        };
      },
    }),
  });

  get isLoading() {
    return this.chat.status !== 'ready';
  }

  append = () =>
    this.chat.sendMessage(
      {
        role: 'user',
        parts: [{ text: 'hi', type: 'text' }],
      },
      {
        body: { 'request-body-key': 'request-body-value' },
        headers: { 'request-header-key': 'request-header-value' },
        metadata: { 'request-metadata-key': 'request-metadata-value' },
      },
    );

  <template>
    <div>
      <div data-testid="loading">{{if this.isLoading "true" "false"}}</div>
      {{#each this.chat.messages key="id" as |m idx|}}
        <div data-testid="message-{{idx}}">{{messageLabel m}}</div>
      {{/each}}

      <button
        type="button"
        data-testid="do-append"
        {{on "click" this.append}}
      ></button>

      {{#if this.options}}
        <div data-testid="on-options">
          {{stringify this.options 2}}
        </div>
      {{/if}}
    </div>
  </template>
}
