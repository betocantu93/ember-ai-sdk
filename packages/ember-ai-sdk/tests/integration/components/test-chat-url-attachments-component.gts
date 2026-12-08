// Port of upstream vue/src/TestChatUrlAttachmentsComponent.vue
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { generateId } from 'ai';
import { mockId } from '@ai-sdk/provider-utils/test';
import { Chat } from '#src/index.ts';
import { stringify } from '../../helpers/chat-ui-helpers.ts';

export default class TestChatUrlAttachmentsComponent extends Component {
  chat = new Chat({
    id: generateId(),
    generateId: mockId(),
  });

  @tracked input = '';

  get isLoading() {
    return this.chat.status !== 'ready';
  }

  submit = (event: SubmitEvent) => {
    event.preventDefault();
    void this.chat.sendMessage({
      text: this.input,
      files: [
        {
          type: 'file',
          mediaType: 'image/png',
          url: 'https://example.com/image.png',
        },
      ],
    });
  };

  updateInput = (event: Event) => {
    this.input = (event.target as HTMLInputElement).value;
  };

  <template>
    <div>
      <div data-testid="messages">
        {{stringify this.chat.messages 2}}
      </div>

      <form data-testid="chat-form" {{on "submit" this.submit}}>
        <input
          value={{this.input}}
          disabled={{this.isLoading}}
          data-testid="message-input"
          {{on "input" this.updateInput}}
        />
        <button type="submit" data-testid="submit-button">Send</button>
      </form>
    </div>
  </template>
}
