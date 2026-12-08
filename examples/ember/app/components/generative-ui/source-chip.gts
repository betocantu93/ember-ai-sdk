// The `source-url` parts: favicon-style chips (a letter badge colored from the hostname, so no
// requests to third-party favicon services). The first source of a run also renders a label.
import Component from '@glimmer/component';
import { htmlSafe } from '@ember/template';
import type { PartSignature } from 'ember-ai-sdk';
import type { GenerativeUIMessage } from '#server/routes/generative-ui.ts';

export default class SourceChip extends Component<PartSignature<GenerativeUIMessage, 'source-url'>> {
  get host() {
    try {
      return new URL(this.args.part.url).hostname.replace(/^www\./, '');
    } catch {
      return this.args.part.url;
    }
  }

  get initial() {
    return this.host.charAt(0).toUpperCase();
  }

  get badgeStyle() {
    let h = 0;
    for (const char of this.host) h = (h * 31 + char.charCodeAt(0)) % 360;
    return htmlSafe(`background: hsl(${h} 65% 46%)`);
  }

  get first() {
    return this.args.message.parts[this.args.index - 1]?.type !== 'source-url';
  }

  <template>
    {{#if this.first}}<span class="gx-sources-label">Sources</span>{{/if}}
    <a class="gx-source" href={{@part.url}} target="_blank" rel="noopener noreferrer" data-testid="source">
      <span class="gx-source__badge" style={{this.badgeStyle}}>{{this.initial}}</span>
      <span class="gx-source__title">{{if @part.title @part.title this.host}}</span>
      <span class="gx-source__host">{{this.host}}</span>
    </a>
  </template>
}
