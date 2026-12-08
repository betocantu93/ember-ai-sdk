// Port of examples/nuxt-openai/pages/use-chat-throttle/index.vue
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { useChat } from 'ember-ai-sdk';
import { nuxtChatTransport, textOf } from './nuxt-shared.ts';
import Suggestions from '../components/suggestions.gts';

// prompts to click instead of typing (the mock model answers these)
const SUGGESTIONS = ['Tell me a long story', 'Explain throttling'];

export default class UseChatThrottleExample extends Component {
  @tracked input = '';

  chat = useChat(this, {
    transport: nuxtChatTransport(),
    // Reduce Markdown and tool rendering work during high-frequency streams.
    // Stream processing and callbacks still run for every incoming chunk.
    throttle: 50,
  });

  get disabled() {
    return this.chat.status !== 'ready';
  }

  get busy() {
    return this.chat.status === 'submitted' || this.chat.status === 'streaming';
  }

  handleSubmit = (event: Event) => {
    event.preventDefault();

    if (this.input.trim() === '') {
      return;
    }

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
      {{#each this.chat.messages key="id" as |message|}}
        <div data-testid="message-{{message.role}}">
          {{if (eq message.role "user") "User: " "AI: "}}
          <span class="pre-wrap">{{textOf message}}</span>
        </div>
      {{/each}}

      {{#if this.busy}}
        <div>
          <button type="button" {{on "click" this.chat.stop}}>Stop</button>
        </div>
      {{/if}}

      {{#if this.chat.error}}
        <div class="error">
          {{this.chat.error.message}}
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
