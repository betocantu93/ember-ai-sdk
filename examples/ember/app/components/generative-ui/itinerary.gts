// The `data-itinerary` part. The server writes it several times with the same id while the
// `planItinerary` tool works: each write replaces `@part.data` in place, so the list grows and each
// stop flips from `loading` to `done`. `key="id"` keeps the rendered stops, so only new ones animate in.
import Component from '@glimmer/component';
import { htmlSafe } from '@ember/template';
import type { PartSignature } from 'ember-ai-sdk';
import type { GenerativeUIMessage } from '#server/routes/generative-ui.ts';

export default class Itinerary extends Component<PartSignature<GenerativeUIMessage, 'data-itinerary'>> {
  get done() {
    return this.args.part.data.items.filter((item) => item.status === 'done').length;
  }

  get total() {
    return this.args.part.data.total;
  }

  get complete() {
    return this.done >= this.total;
  }

  get progress() {
    return htmlSafe(`width: ${(this.done / Math.max(this.total, 1)) * 100}%`);
  }

  <template>
    <div class="gx-card gx-itinerary" data-testid="itinerary">
      <div class="gx-itinerary__head">
        <div>
          <div class="gx-eyebrow">{{if this.complete "Itinerary" "Drafting itinerary…"}}</div>
          <div class="gx-itinerary__title">{{@part.data.title}}</div>
        </div>
        <span class="gx-count" data-testid="itinerary-count">{{this.done}}/{{this.total}}</span>
      </div>
      <div class="gx-progress"><i style={{this.progress}}></i></div>
      <ol class="gx-timeline">
        {{#each @part.data.items key="id" as |item|}}
          <li class="gx-stop gx-stop--{{item.status}}" data-testid="itinerary-item" data-status={{item.status}}>
            <span class="gx-stop__marker">
              {{#if (eq item.status "done")}}
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                  <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              {{else}}
                <span class="gx-spinner gx-spinner--sm"></span>
              {{/if}}
            </span>
            <span class="gx-stop__when">{{item.day}} <b>{{item.time}}</b></span>
            <span class="gx-stop__what">
              <span class="gx-stop__title">{{item.title}}</span>
              <span class="gx-stop__detail">{{item.detail}}</span>
            </span>
          </li>
        {{/each}}
      </ol>
    </div>
  </template>
}
