// Clickable prompts above a chat input, so a demo runs without typing. A click calls `@onPick` with
// the prompt: pages pass the same function their form submits with.
import type { TOC } from '@ember/component/template-only';
import { on } from '@ember/modifier';
import { fn } from '@ember/helper';

export interface SuggestionsSignature {
  Args: {
    prompts: readonly string[];
    onPick: (prompt: string) => void;
    disabled?: boolean;
    label?: string;
  };
}

const Suggestions: TOC<SuggestionsSignature> = <template>
  <div class="suggestions" role="group" aria-label="Suggested prompts">
    <span class="suggestions__label">{{if @label @label "Try:"}}</span>
    {{#each @prompts as |prompt|}}
      <button
        type="button"
        class="suggestion"
        data-testid="try-prompt"
        disabled={{@disabled}}
        {{on "click" (fn @onPick prompt)}}
      >{{prompt}}</button>
    {{/each}}
  </div>
</template>;

export default Suggestions;
