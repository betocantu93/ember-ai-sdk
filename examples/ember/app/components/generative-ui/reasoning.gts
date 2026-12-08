// The `reasoning` part: open while it streams, then it folds into "Thought for Ns".
import Component from '@glimmer/component';
import type { PartSignature } from 'ember-ai-sdk';
import type { GenerativeUIMessage } from '#server/routes/generative-ui.ts';

export default class Reasoning extends Component<PartSignature<GenerativeUIMessage, 'reasoning'>> {
  // not tracked: only read while rendering the label, which `@part.state` already invalidates
  startedAt = Date.now();
  endedAt: number | undefined;

  get streaming() {
    return this.args.part.state === 'streaming';
  }

  get label() {
    if (this.streaming) return 'Thinking…';
    this.endedAt ??= Date.now();
    const seconds = Math.max(1, Math.round((this.endedAt - this.startedAt) / 1000));
    return `Thought for ${seconds}s`;
  }

  <template>
    <details class="gx-reasoning" open={{this.streaming}} data-testid="reasoning">
      <summary>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3zM18.5 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z" fill="currentColor" />
        </svg>
        <span class={{if this.streaming "gx-shimmer"}}>{{this.label}}</span>
        <svg class="gx-chevron" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <path d="M5 6l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        </svg>
      </summary>
      <div class="gx-reasoning__text">{{@part.text}}</div>
    </details>
  </template>
}
