// Port of examples/nuxt-openai/pages/completion/index.vue
// Upstream also renders `<pre>{{ data }}</pre>`, but `useCompletion` of @ai-sdk/vue has no `data`
// (it is always undefined there), so it is left out. Upstream posts to /api/completion; ours to
// /api/nuxt-completion (see server/routes/nuxt-completion.ts).
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { useCompletion } from 'ember-ai-sdk';

export default class NuxtCompletionExample extends Component {
  completion = useCompletion(this, { api: '/api/nuxt-completion' });

  <template>
    <div class="ai-example">
      <h4>useCompletion Example</h4>
      <div class="completion" data-testid="completion">{{this.completion.completion}}</div>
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
