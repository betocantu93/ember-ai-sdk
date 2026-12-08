// Port of upstream vue/src/TestChatAppendAttachmentsComponent.vue
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { generateId } from 'ai';
import { mockId } from '@ai-sdk/provider-utils/test';
import { Chat } from '#src/index.ts';
import { stringify } from '../../helpers/chat-ui-helpers.ts';

export default class TestChatAppendAttachmentsComponent extends Component {
  chat = new Chat({
    id: generateId(),
    generateId: mockId(),
  });

  append = () =>
    this.chat.sendMessage({
      parts: [
        {
          type: 'file',
          url: 'https://example.com/image.png',
          mediaType: 'image/png',
        },
        {
          type: 'text',
          text: 'Message with image attachment',
        },
      ],
    });

  <template>
    <div>
      <div data-testid="messages">
        {{stringify this.chat.messages 2}}
      </div>

      <button
        type="button"
        data-testid="do-append"
        {{on "click" this.append}}
      ></button>
    </div>
  </template>
}
