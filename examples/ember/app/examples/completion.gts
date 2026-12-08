// Port of examples/sveltekit-openai/src/routes/completion/+page.svelte
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { useCompletion } from 'ember-ai-sdk';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function debounced<T extends (...args: any[]) => void>(fn: T, delay: number): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout>;
  return function (...args: Parameters<T>): void {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

export default class CompletionExample extends Component {
  completion = useCompletion(this);

  submit = debounced(this.completion.handleSubmit, 300);

  handleKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Tab' && this.completion.completion) {
      event.preventDefault();
      this.completion.input += ' ' + this.completion.completion;
      this.completion.completion = '';
    }
    this.submit(event);
  };

  get suggestion() {
    return this.completion.input + ' ' + this.completion.completion;
  }

  <template>
    <main class="ai-example">
      <div class="autocomplete">
        <div class="autocomplete-suggestion" data-testid="suggestion">
          {{#if this.completion.completion}}
            {{this.suggestion}}
          {{/if}}
        </div>
        <textarea
          placeholder="Start typing to generate autocompletions..."
          value={{this.completion.input}}
          {{on "input" this.completion.handleInputChange}}
          {{on "keydown" this.handleKeydown}}
        ></textarea>
      </div>
    </main>
  </template>
}
