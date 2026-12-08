// Port of upstream vue/src/TestChatToolInvocationsComponent.vue
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import { isStaticToolUIPart, type UIMessage } from 'ai';
import { Chat } from '#src/index.ts';
import { eq, getText, stringify } from '../../helpers/chat-ui-helpers.ts';

const toolParts = (message: UIMessage) =>
  message.parts.filter(isStaticToolUIPart);

export default class TestChatToolInvocationsComponent extends Component {
  chat = new Chat({});

  addResult = (toolCallId: string) =>
    this.chat.addToolOutput({
      toolCallId,
      tool: 'test-tool',
      output: 'test-result',
    });

  append = () =>
    this.chat.sendMessage({
      text: 'hi',
    });

  <template>
    <div>
      {{#each this.chat.messages key="id" as |m idx|}}
        <div data-testid="message-{{idx}}">
          {{#each (toolParts m) key="toolCallId" as |toolPart toolIdx|}}
            <div>
              {{stringify toolPart}}
              {{#if (eq toolPart.state "input-available")}}
                <button
                  type="button"
                  data-testid="add-result-{{toolIdx}}"
                  {{on "click" (fn this.addResult toolPart.toolCallId)}}
                ></button>
              {{/if}}
            </div>
          {{/each}}
          <div data-testid="text-{{idx}}">{{getText m}}</div>
        </div>
      {{/each}}

      <button
        type="button"
        data-testid="do-append"
        {{on "click" this.append}}
      ></button>
    </div>
  </template>
}
