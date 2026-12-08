// Port of examples/nuxt-openai/pages/index.vue
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';
import { useChat } from 'ember-ai-sdk';
import { nuxtChatTransport, textOf } from './nuxt-shared.ts';
import Suggestions from '../components/suggestions.gts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = ['Hi! What can you do?', 'Tell me something interesting'];

export default class NuxtChatExample extends Component {
  chat = useChat(this, { transport: nuxtChatTransport() });
  @tracked input = '';

  get disabled() {
    return this.chat.status !== 'ready';
  }

  get busy() {
    return this.chat.status === 'submitted' || this.chat.status === 'streaming';
  }

  handleSubmit = (e: Event) => {
    e.preventDefault();
    void this.chat.sendMessage({ text: this.input });
    this.input = '';
  };

  updateInput = (e: Event) => {
    this.input = (e.target as HTMLInputElement).value;
  };

  get suggestionsDisabled() {
    return this.chat.status !== 'ready';
  }

  /** A suggestion chip: sends the prompt like the form does. */
  pick = (text: string) => void this.chat.sendMessage({ text });

  <template>
    <div class="ai-example">
      {{#each this.chat.messages key="id" as |m|}}
        <div data-testid="message-{{m.role}}">
          {{if (eq m.role "user") "User: " "AI: "}}
          <span class="pre-wrap">{{textOf m}}</span>
        </div>
      {{/each}}

      {{#if this.busy}}
        <div class="muted">
          {{#if (eq this.chat.status "submitted")}}
            <div>Loading...</div>
          {{/if}}
          <button type="button" class="secondary" {{on "click" this.chat.stop}}>Stop</button>
        </div>
      {{/if}}

      {{#if this.chat.error}}
        <div>
          <div class="error">An error occurred.</div>
          <button type="button" class="secondary" {{on "click" (fn this.chat.regenerate undefined)}}>Retry</button>
        </div>
      {{/if}}

      <Suggestions @prompts={{SUGGESTIONS}} @onPick={{this.pick}} @disabled={{this.suggestionsDisabled}} />
      <form {{on "submit" this.handleSubmit}}>
        <input
          value={{this.input}}
          placeholder="Say something..."
          disabled={{this.disabled}}
          {{on "input" this.updateInput}}
        />
      </form>
    </div>
  </template>
}
