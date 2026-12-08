// Port of examples/nuxt-openai/pages/use-chat-attachments/index.vue
import Component from '@glimmer/component';
import { cached, tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { useChat } from 'ember-ai-sdk';
import { filesOf, nuxtChatTransport, textOf } from './nuxt-shared.ts';
import Suggestions from '../components/suggestions.gts';
import { SAMPLE_IMAGES } from '../components/sample-images.ts';

// prompts to click instead of typing: the first one attaches two bundled sample images
const SUGGESTIONS = ['Describe these sample images', 'Hello without images'];

export default class UseChatAttachmentsExample extends Component {
  chat = useChat(this, { transport: nuxtChatTransport() });

  @tracked files: FileList | null = null;
  @tracked input = '';

  submit = (e: Event) => {
    e.preventDefault();

    void this.chat.sendMessage({
      text: this.input,
      files: this.files ?? undefined,
    });

    this.files = null;
    (e.target as HTMLFormElement).querySelector<HTMLInputElement>('input[type=file]')!.value = '';
  };

  @cached
  get filesWithUrl() {
    if (!this.files) return [];

    return Array.from(this.files).map((file) => ({
      file,
      url: URL.createObjectURL(file),
    }));
  }

  updateFiles = (e: Event) => {
    this.files = (e.target as HTMLInputElement).files;
  };

  updateInput = (e: Event) => {
    this.input = (e.target as HTMLInputElement).value;
  };

  /** A suggestion chip: sends the prompt (with the sample images for the first one) like the form does. */
  pick = (text: string) => {
    void this.chat.sendMessage({ text, files: text === SUGGESTIONS[0] ? SAMPLE_IMAGES : undefined });
  };

  <template>
    <div class="ai-example">
      {{#each this.chat.messages key="id" as |message|}}
        <div data-testid="message-{{message.role}}">
          <strong>{{message.role}}: </strong>
          <span class="pre-wrap">{{textOf message}}</span>

          {{#let (filesOf message) as |attachments|}}
            {{#if attachments.length}}
              <div class="row">
                {{#each attachments as |attachment|}}
                  <img src={{attachment.url}} class="thumb" alt="" />
                {{/each}}
              </div>
            {{/if}}
          {{/let}}
        </div>
      {{/each}}

      <Suggestions @prompts={{SUGGESTIONS}} @onPick={{this.pick}} @disabled={{not (eq this.chat.status "ready")}} />
      <form class="composer" {{on "submit" this.submit}}>
        <div class="row">
          {{#each this.filesWithUrl key="file.name" as |file|}}
            <img src={{file.url}} class="thumb" alt="" />
          {{/each}}
        </div>
        <input type="file" accept="image/*" multiple {{on "change" this.updateFiles}} />
        <input value={{this.input}} placeholder="Say something..." {{on "input" this.updateInput}} />
      </form>
    </div>
  </template>
}
