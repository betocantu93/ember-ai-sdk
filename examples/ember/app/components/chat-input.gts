// Port of examples/ai-e2e-next/components/chat-input.tsx
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';

export interface ChatInputSignature {
  Args: {
    status: string;
    onSubmit: (text: string) => void;
    stop?: () => void;
  };
}

export default class ChatInput extends Component<ChatInputSignature> {
  @tracked text = '';

  get showStop() {
    return (
      this.args.stop !== undefined &&
      (this.args.status === 'streaming' || this.args.status === 'submitted')
    );
  }

  submit = (e: SubmitEvent) => {
    e.preventDefault();
    if (this.text.trim() === '') return;
    this.args.onSubmit(this.text);
    this.text = '';
  };

  update = (e: Event) => {
    this.text = (e.target as HTMLInputElement).value;
  };

  stop = () => {
    this.args.stop?.();
  };

  <template>
    <form class="chat-input" {{on "submit" this.submit}}>
      <input
        placeholder="Say something..."
        disabled={{not (eq @status "ready")}}
        value={{this.text}}
        {{on "input" this.update}}
      />
      {{#if this.showStop}}
        <button type="submit" {{on "click" this.stop}}>Stop</button>
      {{/if}}
    </form>
  </template>
}
