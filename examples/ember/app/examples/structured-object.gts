// Port of examples/sveltekit-openai/src/routes/structured-object/+page.svelte
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { useObject } from 'ember-ai-sdk';
import { notificationSchema } from '#server/schemas/structured-object-schema.ts';
import Suggestions from '../components/suggestions.gts';

// themes to click instead of typing
const SUGGESTIONS = ['Messages during finals week', 'A product launch', 'Planning a road trip'];

export default class StructuredObjectExample extends Component {
  structuredObject = useObject(this, {
    api: '/api/structured-object',
    schema: notificationSchema,
  });

  @tracked input = '';
  @tracked userMessage = '';

  handleSubmit = (e: Event) => {
    this.userMessage = this.input;
    e.preventDefault();
    void this.structuredObject.submit(this.input);
    this.input = '';
  };

  updateInput = (e: Event) => {
    this.input = (e.target as HTMLTextAreaElement).value;
  };

  onKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.handleSubmit(e);
    }
  };

  /** A suggestion chip: submits the theme like the form does. */
  pick = (theme: string) => {
    this.userMessage = theme;
    void this.structuredObject.submit(theme);
  };

  <template>
    <main class="chat">
      <div class="messages">
        {{#if this.userMessage}}
          <div class="bubble user" data-testid="user-message">Me: {{this.userMessage}}</div>
        {{/if}}
        {{#each this.structuredObject.object.notifications as |notification|}}
          <div class="bubble assistant" data-testid="notification">
            {{notification.name}}: {{notification.message}}
          </div>
        {{/each}}
      </div>
      <form class="composer" {{on "submit" this.handleSubmit}}>
        <Suggestions @prompts={{SUGGESTIONS}} @onPick={{this.pick}} @disabled={{this.structuredObject.loading}} />
        <textarea
          placeholder="Think of a theme to generate three notifications..."
          value={{this.input}}
          {{on "input" this.updateInput}}
          {{on "keydown" this.onKeydown}}
        ></textarea>
        <div class="row">
          <button aria-label="Clear" type="button" class="secondary" {{on "click" this.structuredObject.clear}}>
            Clear
          </button>
          <button aria-label="Send message" disabled={{this.structuredObject.loading}} type="submit">Send</button>
        </div>
      </form>
    </main>
  </template>
}
