// Port of examples/nuxt-openai/pages/completion/index.vue
// Upstream also renders `<pre>{{ data }}</pre>`, but `useCompletion` of @ai-sdk/vue has no `data`
// (it is always undefined there), so it is left out. Upstream posts to /api/completion; ours to
// /api/nuxt-completion (see server/routes/nuxt-completion.ts).
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { useCompletion } from 'ember-ai-sdk';
import Suggestions from '../components/suggestions.gts';

// prompts to click instead of typing
const SUGGESTIONS = ['Write a haiku about Ember', 'Explain streaming in one sentence'];

export default class NuxtCompletionExample extends Component {
  completion = useCompletion(this, { api: '/api/nuxt-completion' });

  /** A suggestion chip: fills the input and submits it. */
  pick = (prompt: string) => {
    this.completion.input = prompt;
    void this.completion.complete(prompt);
  };

  <template>
    <div class="ai-example">
      <h4>useCompletion Example</h4>
      <div class="completion" data-testid="completion">{{this.completion.completion}}</div>
      <Suggestions @prompts={{SUGGESTIONS}} @onPick={{this.pick}} @disabled={{this.completion.loading}} />
      <form {{on "submit" this.completion.handleSubmit}}>
        <input
          value={{this.completion.input}}
          placeholder="Say something..."
          {{on "input" this.completion.handleInputChange}}
        />
      </form>
    </div>
  </template>
}
