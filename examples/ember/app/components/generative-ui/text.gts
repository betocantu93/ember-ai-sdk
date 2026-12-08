// The `text` part, with a blinking caret while it streams.
import type { TOC } from '@ember/component/template-only';
import type { PartSignature } from 'ember-ai-sdk';
import type { GenerativeUIMessage } from '#server/routes/generative-ui.ts';

const Text: TOC<PartSignature<GenerativeUIMessage, 'text'>> = <template>
  <div class="gx-text">{{@part.text}}{{#if (eq @part.state "streaming")}}<span class="gx-caret" aria-hidden="true"></span>{{/if}}</div>
</template>;

export default Text;
